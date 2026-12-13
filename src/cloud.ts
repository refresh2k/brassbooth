/**
 * Guarded cloud generation for step-4 readings.
 *
 * Every prompt is leak-scanned against the stored birth data BEFORE
 * any network call: only the approved summary, computed positions,
 * and card names may travel. All calls go to the Booth's own model
 * through the site shim, with an IN_CLOUD badge on the result.
 */
import { cleanGeneratedText } from "./clean-text";
import { jetsonChat, ModelUnavailableError } from "./model-backend";
import {
  CloudFallbackBlockedError,
  DeviceUnavailableError,
} from "./nano";
import { getPrefs, type BirthData } from "./store";
import { findLeaks } from "./summary";

/**
 * The port's remote-model labels. The site shim decides which model
 * actually answers (the Booth's own Jetson) and readings record the
 * model id the server reports; these constants remain as the
 * request-side labels the rest of the app was built against — the
 * two attempts keep distinct labels so logs and tests can tell
 * them apart, though both reach the same Jetson.
 */
export const FLASH_MODEL = "jetson";
/**
 * Full chart readings make a "Pro" attempt first and fall back to
 * the standard attempt openly on ANY failure. In this port both
 * attempts reach the same Jetson through the shim, so the fallback
 * is a plain retry; if it also fails, ITS error surfaces. The leak
 * screen runs first and is unaffected.
 */
export const PRO_MODEL = "jetson-pro";

export interface CloudReading {
  text: string;
  inferenceSource: string;
  model: string;
  /**
   * Why generation stopped, when the backend reports it: "stop" for
   * a complete reply, "length" when the token budget cut the text
   * off mid-thought. Absent from test fakes and older replies.
   */
  finishReason?: string | null;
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
    err instanceof CloudFallbackBlockedError ||
    err instanceof ModelUnavailableError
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
  if (/cut off/i.test(msg)) {
    return "That reading ran long and was cut off before it finished — nothing was saved. Give it another try.";
  }
  if (
    /failed to fetch|fetch-error|error fetching|network|load failed|high demand|\[50[023]\]|https?:\/\//i.test(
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
 * Client-side cap for EVERY generation attempt: the shim call
 * takes no abort signal, so a lost race abandons the attempt and
 * raises CloudTimeoutError. No view keeps a spinner past this cap.
 * The Booth's Jetson answers in ~15-25 s and a full chart reading
 * can run longer, so the cap is generous.
 */
export const GENERATE_TIMEOUT_MS = 180_000;

type FetchContent = (
  modelId: string,
  input: string,
  maxTokens?: number,
) => Promise<CloudReading>;

async function sdkFetchContent(
  modelId: string,
  input: string,
  maxTokens?: number,
): Promise<CloudReading> {
  void modelId; // The shim's server-side config picks the model.
  const reply = await jetsonChat(input, { maxTokens });
  return {
    text: reply.text,
    inferenceSource: "in_cloud",
    model: reply.model,
    finishReason: reply.finishReason,
  };
}

// Test hooks: fake the fetch boundary and shorten the cap. Null
// (the default) runs the real shim call with the real cap.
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
  maxTokens?: number,
): Promise<CloudReading> {
  const fetch = fetchForTests ?? sdkFetchContent;
  const ms = timeoutForTests ?? GENERATE_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const reading = await Promise.race([
      fetch(modelId, input, maxTokens),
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
  /**
   * Output budget for this call, in tokens. The model reasons
   * before it writes and the reasoning shares the budget; long
   * readings pass a larger one. Absent = the backend default.
   */
  maxTokens?: number;
}

export async function cloudGenerate(
  input: string,
  opts: CloudOptions,
): Promise<CloudReading> {
  assertNoLeaks(opts.screen ?? input, opts.birth);
  return generate(opts.model ?? FLASH_MODEL, input, opts.maxTokens);
}

/**
 * Full chart reading: the "Pro" attempt first, the standard
 * attempt on ANY failure — fetch/network, timeout, or anything
 * else the shim throws. A reply the budget cut off mid-thought
 * (finish_reason "length") counts as a failure too: the standard
 * attempt runs, and if it is also cut off, an error surfaces
 * rather than a truncated reading being saved as if it were
 * finished. If the second attempt throws, ITS error surfaces.
 * The leak screen runs first and is unaffected.
 */
export async function cloudGeneratePro(
  input: string,
  opts: CloudOptions,
): Promise<CloudReading & { fellBack: boolean }> {
  assertNoLeaks(opts.screen ?? input, opts.birth);
  try {
    const reading = await generate(PRO_MODEL, input, opts.maxTokens);
    if (reading.finishReason !== "length") {
      return { ...reading, fellBack: false };
    }
    // Cut off mid-thought: fall through to the standard attempt.
  } catch {
    // Any Pro failure falls back the same way.
  }
  const reading = await generate(FLASH_MODEL, input, opts.maxTokens);
  if (reading.finishReason === "length") {
    throw new Error(
      "The reading ran long and was cut off before it finished.",
    );
  }
  return { ...reading, fellBack: true };
}
