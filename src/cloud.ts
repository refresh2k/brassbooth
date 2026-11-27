/**
 * Guarded cloud generation for step-4 readings.
 *
 * Every prompt is leak-scanned against the stored birth data BEFORE
 * any SDK call: only the approved summary, computed positions, and
 * card names may travel. All calls are ONLY_IN_CLOUD with an
 * IN_CLOUD badge on the result.
 */
import { InferenceMode, getGenerativeModel } from "firebase/ai";
import { cleanGeneratedText } from "./clean-text";
import { getFirebase } from "./firebase";
import {
  CloudFallbackBlockedError,
  DeviceUnavailableError,
} from "./nano";
import { getPrefs, type BirthData } from "./store";
import { findLeaks } from "./summary";

export const FLASH_MODEL = "gemini-3.5-flash-lite";
/**
 * Pro attempt for full chart readings, falling back to Flash openly
 * on ANY Pro failure — billing, fetch, timeout, or anything else.
 * Note: gemini-3.8-flash 500s on the v1beta AI Logic route as of Nov
 * 2026 despite being docs-current — do not switch to it untested.
 */
export const PRO_MODEL = "gemini-4-hydrogen";

export interface CloudReading {
  text: string;
  inferenceSource: string;
  model: string;
}

export class StrictModeError extends Error {
  constructor() {
    super(
      "Cloud mode is off, so this reading can't be created in the cloud. " +
        "Turn cloud mode on in Settings to continue.",
    );
  }
}

/**
 * Human-readable cloud errors. Quota exhaustion becomes a plain
 * sentence with the reset wait; timeouts and fetch/network failures
 * become plain sentences too. Raw SDK URLs and "(AI/...)" strings
 * never reach the UI: anything unrecognised becomes one fixed
 * sentence and the raw message goes to the log. Only errors whose
 * messages are already fixed user-safe copy pass through.
 */
export function friendlyCloudError(err: unknown): string {
  if (
    err instanceof StrictModeError ||
    err instanceof LeakyInputError ||
    err instanceof DeviceUnavailableError ||
    err instanceof CloudFallbackBlockedError
  ) {
    return err.message;
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/429|quota|QuotaFailure|RESOURCE_EXHAUSTED/i.test(msg)) {
    const hours = msg.match(/retry in (\d+)h(\d+)m/i);
    const wait = hours
      ? `about ${hours[1]}h${hours[2] === "00" ? "" : hours[2] + "m"}`
      : "a few hours";
    return (
      `You've used today's free readings — more will be available in ${wait}. ` +
      "Your interview, summary, diary, palm reading and calendar still work."
    );
  }
  if (err instanceof CloudTimeoutError || /\btimed?\s?out\b/i.test(msg)) {
    return "The reading took too long and timed out — check your connection and try again.";
  }
  if (
    /failed to fetch|fetch-error|error fetching from|firebasevertexai|generatecontent|\(AI\/|network|load failed|high demand|\[50[023]\]|https?:\/\//i.test(
      msg,
    )
  ) {
    return "Couldn't reach the reading service — check your connection and try again.";
  }
  console.warn("[brass-booth] cloud error:", msg);
  return "Something went wrong creating this reading — check your connection and try again.";
}

/** Refuse cloud work when strict mode is on. Zero requests sent. */
export async function assertCloudAllowed(): Promise<void> {
  const prefs = await getPrefs();
  if (prefs.localOnly) throw new StrictModeError();
}

export class LeakyInputError extends Error {
  leaks: string[];
  constructor(leaks: string[]) {
    super(
      "Something in your summary looks like personal details, so this reading " +
        "was stopped before anything was sent. Check your summary in the Summary " +
        "tab and try again.",
    );
    this.leaks = leaks;
  }
}

/** Throw when the prompt carries identifying fragments. Pure. */
export function assertNoLeaks(
  input: string,
  birth: BirthData | null,
): void {
  const leaks = findLeaks(input, birth);
  if (leaks.length > 0) throw new LeakyInputError(leaks);
}

/** Raised when a generation attempt outlasts the client-side cap. */
export class CloudTimeoutError extends Error {
  constructor(ms: number) {
    super(`Cloud generation timed out after ${Math.round(ms / 1000)}s`);
    this.name = "CloudTimeoutError";
  }
}

/**
 * Client-side cap for EVERY generation attempt: the Firebase AI
 * Logic web SDK takes no abort signal, so a lost race abandons the
 * attempt and raises CloudTimeoutError. No view keeps a spinner
 * past this cap.
 */
export const GENERATE_TIMEOUT_MS = 45_000;

type FetchContent = (
  modelId: string,
  input: string,
) => Promise<CloudReading>;

async function sdkFetchContent(
  modelId: string,
  input: string,
): Promise<CloudReading> {
  const { ai } = getFirebase();
  const model = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: modelId },
  });
  const result = await model.generateContent(input);
  return {
    text: result.response.text().trim(),
    inferenceSource: result.response.inferenceSource ?? "unknown",
    model: modelId,
  };
}

// Test hooks: fake the SDK boundary and shorten the cap. Null (the
// default) runs the real SDK call with the real 45s cap.
let fetchForTests: FetchContent | null = null;
let timeoutForTests: number | null = null;

/** @internal */
export function __setCloudFetchForTests(fn: FetchContent | null): void {
  fetchForTests = fn;
}

/** @internal */
export function __setCloudTimeoutForTests(ms: number | null): void {
  timeoutForTests = ms;
}

async function generate(
  modelId: string,
  input: string,
): Promise<CloudReading> {
  const fetch = fetchForTests ?? sdkFetchContent;
  const ms = timeoutForTests ?? GENERATE_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const reading = await Promise.race([
      fetch(modelId, input),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new CloudTimeoutError(ms)), ms);
      }),
    ]);
    // Single choke point: every cloud surface is cleaned at the
    // source, including text later spoken by TTS from this result.
    return { ...reading, text: cleanGeneratedText(reading.text) };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export interface CloudOptions {
  birth: BirthData | null;
  /**
   * User-controlled text to scan (e.g. the approved summary). The rest
   * of the prompt is app-assembled constants, computed numbers, and
   * today's date — safe by construction. Defaults to the whole input.
   */
  screen?: string;
  model?: string;
}

export async function cloudGenerate(
  input: string,
  opts: CloudOptions,
): Promise<CloudReading> {
  assertNoLeaks(opts.screen ?? input, opts.birth);
  return generate(opts.model ?? FLASH_MODEL, input);
}

/**
 * Full chart reading: Pro when the project allows it, Flash otherwise.
 * Pro needs Blaze billing; Spark projects fall back openly.
 * ANY Pro failure falls back —
 * billing/access, fetch/network, timeout, or anything else the SDK
 * throws — because Flash is the known-good path. If the Flash attempt
 * also fails, ITS error surfaces. The leak screen runs first and is
 * unaffected.
 */
export async function cloudGeneratePro(
  input: string,
  opts: CloudOptions,
): Promise<CloudReading & { fellBack: boolean }> {
  assertNoLeaks(opts.screen ?? input, opts.birth);
  try {
    const reading = await generate(PRO_MODEL, input);
    return { ...reading, fellBack: false };
  } catch {
    const reading = await generate(FLASH_MODEL, input);
    return { ...reading, fellBack: true };
  }
}
