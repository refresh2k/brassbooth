/**
 * On-device model (Gemini Nano) availability check.
 *
 * Probes the Chrome built-in AI Prompt API in both its historical shape
 * (`window.ai.languageModel.capabilities()`) and its current shape
 * (`LanguageModel.availability()`), without ever throwing: when Nano is
 * missing the app must degrade to cloud inference, never break the flow.
 */

export type NanoStatus =
  | "checking"
  | "available" // Nano session can be created on this device.
  | "downloadable" // Supported but the model needs downloading first.
  | "unavailable"; // No on-device model — cloud fallback applies.

export interface NanoReport {
  status: NanoStatus;
  /** Machine detail for logging — never shown to the user. */
  detail: string;
  /** Which API surface answered, if any. */
  api: "language-model" | "window.ai" | "none";
}

/**
 * Strict on-device call with no on-device model available. The
 * message is fixed user-safe copy; the probe detail rides on
 * properties for logging, never in `message`.
 */
export class DeviceUnavailableError extends Error {
  status: string;
  detail: string;
  constructor(status: string, detail: string) {
    super("On-device model unavailable on this device.");
    this.name = "DeviceUnavailableError";
    this.status = status;
    this.detail = detail;
  }
}

/**
 * The SDK answered a strict on-device call from the cloud. Refused
 * client-side; the message is fixed user-safe copy, the reported
 * source stays on a property for logging.
 */
export class CloudFallbackBlockedError extends Error {
  source: string;
  constructor(source: string) {
    super(
      "This reading has to stay on your device, so it can't use the cloud. " +
        "Try it on a device that can run readings privately.",
    );
    this.name = "CloudFallbackBlockedError";
    this.source = source;
  }
}

interface LegacyCapabilities {
  available?: "readily" | "after-download" | "no";
}

function isRecord(v: unknown): v is Record<string, unknown> {
  // Classes are functions, not objects — LanguageModel is a class
  // with static methods, so both shapes must pass here.
  return (
    (typeof v === "object" && v !== null) || typeof v === "function"
  );
}

/** Current Prompt API: `LanguageModel.availability()`. */
async function probeLanguageModel(): Promise<NanoReport | null> {
  const LM = (globalThis as Record<string, unknown>).LanguageModel;
  if (!isRecord(LM) || typeof LM.availability !== "function") return null;

  try {
    const availability = (await (
      LM.availability as (o?: unknown) => Promise<unknown>
    ).call(LM)) as string;
    if (availability === "available") {
      return {
        status: "available",
        detail: "LanguageModel.availability() → available",
        api: "language-model",
      };
    }
    if (availability === "downloadable" || availability === "downloading") {
      return {
        status: "downloadable",
        detail: `LanguageModel.availability() → ${availability}`,
        api: "language-model",
      };
    }
    return {
      status: "unavailable",
      detail: `LanguageModel.availability() → ${String(availability)}`,
      api: "language-model",
    };
  } catch (err) {
    return {
      status: "unavailable",
      detail: `LanguageModel.availability() threw: ${String(err)}`,
      api: "language-model",
    };
  }
}

/** Legacy shape: `window.ai.languageModel.capabilities()`. */
async function probeWindowAi(): Promise<NanoReport | null> {
  const wai = (globalThis as Record<string, unknown>).ai;
  if (!isRecord(wai)) return null;
  const lm = wai.languageModel ?? wai.language_model;
  if (!isRecord(lm) || typeof lm.capabilities !== "function") return null;

  try {
    const caps = (await (lm.capabilities as () => Promise<unknown>).call(
      lm,
    )) as LegacyCapabilities;
    if (caps.available === "readily") {
      return {
        status: "available",
        detail: "window.ai capabilities → readily",
        api: "window.ai",
      };
    }
    if (caps.available === "after-download") {
      return {
        status: "downloadable",
        detail: "window.ai capabilities → after-download",
        api: "window.ai",
      };
    }
    return {
      status: "unavailable",
      detail: `window.ai capabilities → ${String(caps.available)}`,
      api: "window.ai",
    };
  } catch (err) {
    return {
      status: "unavailable",
      detail: `window.ai capabilities threw: ${String(err)}`,
      api: "window.ai",
    };
  }
}

/**
 * Detect on-device Gemini Nano. Resolves with a report; rejects never.
 * Missing APIs, exceptions, and non-Chrome browsers all yield
 * `{ status: "unavailable" }` so callers can fall back to cloud inference.
 */
export async function checkNanoAvailability(): Promise<NanoReport> {
  try {
    return (
      (await probeLanguageModel()) ??
      (await probeWindowAi()) ?? {
        status: "unavailable",
        detail: "No on-device language model API found in this browser",
        api: "none",
      }
    );
  } catch (err) {
    return {
      status: "unavailable",
      detail: `Availability check failed safely: ${String(err)}`,
      api: "none",
    };
  }
}
