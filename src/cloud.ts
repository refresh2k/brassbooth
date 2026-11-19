/**
 * Guarded cloud generation for step-4 readings.
 *
 * Every prompt is leak-scanned against the stored birth data BEFORE
 * any SDK call: only the approved summary, computed positions, and
 * card names may travel. All calls are ONLY_IN_CLOUD with an
 * IN_CLOUD badge on the result.
 */
import { InferenceMode, getGenerativeModel } from "firebase/ai";
import { getFirebase } from "./firebase";
import { getPrefs, type BirthData } from "./store";
import { findLeaks } from "./summary";

export const FLASH_MODEL = "gemini-3.5-flash-lite";
/**
 * Pro attempt for full chart readings, falling back to Flash openly
 * (billing, access, and not-found errors all match isBillingOrAccess).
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
      "Strict mode is on — turn off “Keep everything on this device” for cloud readings.",
    );
  }
}

/**
 * Human-readable cloud errors. Quota exhaustion becomes a plain
 * sentence with the reset wait; everything else passes through.
 */
export function friendlyCloudError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/429|quota|QuotaFailure|RESOURCE_EXHAUSTED/i.test(msg)) {
    const hours = msg.match(/retry in (\d+)h(\d+)m/i);
    const wait = hours
      ? `about ${hours[1]}h${hours[2] === "00" ? "" : hours[2] + "m"}`
      : "a few hours";
    return (
      `Free daily quota spent — resets in ${wait}. ` +
      "On-device features (interview, summary, reflection, palm, chart, calendar) keep working."
    );
  }
  return msg;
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
      `Cloud input blocked: possible identifiers (${leaks.join(", ")}). ` +
        "Edit the approved summary first.",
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

async function generate(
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

function isBillingOrAccess(err: unknown): boolean {
  return /billing|blaze|permission|forbidden|403|not.?found|404/i.test(
    String(err),
  );
}

/**
 * Full chart reading: Pro when the project allows it, Flash otherwise.
 * Pro needs Blaze billing; Spark projects fall back openly and the UI
 * says which model wrote the reading.
 */
export async function cloudGeneratePro(
  input: string,
  opts: CloudOptions,
): Promise<CloudReading & { fellBack: boolean }> {
  assertNoLeaks(opts.screen ?? input, opts.birth);
  try {
    const reading = await generate(PRO_MODEL, input);
    return { ...reading, fellBack: false };
  } catch (err) {
    if (!isBillingOrAccess(err)) throw err;
    const reading = await generate(FLASH_MODEL, input);
    return { ...reading, fellBack: true };
  }
}
