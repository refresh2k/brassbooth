/**
 * On-device-first chat through Firebase AI Logic hybrid inference.
 *
 * Every call here routes through the SDK — Chrome's built-in model when
 * present, cloud fallback otherwise. The response's `inferenceSource`
 * drives the ON_DEVICE / IN_CLOUD badges. No direct model calls.
 */

import {
  InferenceMode,
  getGenerativeModel,
  type GenerativeModel,
  type Part,
} from "firebase/ai";
import { CLOUD_TEST_MODEL } from "./ai-test";
import { getFirebase } from "./firebase";
import { checkNanoAvailability } from "./nano";

export interface NanoReply {
  text: string;
  inferenceSource: string;
}

export class DeviceUnavailableError extends Error {}
export class CloudFallbackBlockedError extends Error {}

/** Fixed, data-free prompt for the on-device test call. */
export const ONDEVICE_TEST_PROMPT =
  "Reply with exactly this sentence and nothing else: " +
  "'Nano is live on this device.'";

const models = new Map<string, GenerativeModel>();

function modelFor(localOnly: boolean): GenerativeModel {
  const key = localOnly ? "device" : "prefer-device";
  const cached = models.get(key);
  if (cached) return cached;
  const { ai } = getFirebase();
  const model = localOnly
    ? getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE })
    : getGenerativeModel(ai, {
        mode: InferenceMode.PREFER_ON_DEVICE,
        inCloudParams: { model: CLOUD_TEST_MODEL },
      });
  models.set(key, model);
  return model;
}

/**
 * One single-turn prompt to the on-device-first model.
 * Throws when localOnly is set but no on-device model exists.
 */
export async function askNano(
  prompt: string,
  localOnly: boolean,
): Promise<NanoReply> {
  const result = await modelFor(localOnly).generateContent(prompt);
  return {
    text: result.response.text().trim(),
    inferenceSource: result.response.inferenceSource ?? "unknown",
  };
}

/** Friendly copy for the strict-mode failure (no Nano on device). */
export function isDeviceUnavailable(err: unknown): boolean {
  if (
    err instanceof DeviceUnavailableError ||
    err instanceof CloudFallbackBlockedError
  ) {
    return true;
  }
  const msg = String(err);
  return (
    /only_on_device|on-device|on_device|unavailable|download/i.test(msg) &&
    !/api key|permission|quota/i.test(msg)
  );
}

/**
 * Strict on-device call for "Keep everything on this device" mode.
 *
 * The SDK silently falls back to cloud inference for ONLY_ON_DEVICE
 * when no on-device model exists (observed: request to
 * gemini-3.5-flash-lite), so strict mode is enforced client-side:
 * refuse before any SDK call unless Nano reports available, and
 * discard any reply the SDK did not actually run on-device.
 * Fails closed in both directions.
 */
export async function askNanoStrict(prompt: string): Promise<NanoReply> {
  return askNanoStrictParts([prompt]);
}

/** Strict on-device call with multimodal parts (text + image). */
export async function askNanoStrictParts(
  parts: (string | Part)[],
): Promise<NanoReply> {
  const availability = await checkNanoAvailability();
  if (availability.status !== "available") {
    throw new DeviceUnavailableError(
      `On-device model ${availability.status}: ${availability.detail}`,
    );
  }
  const result = await modelFor(true).generateContent(parts);
  const reply: NanoReply = {
    text: result.response.text().trim(),
    inferenceSource: result.response.inferenceSource ?? "unknown",
  };
  if (reply.inferenceSource !== "on_device") {
    throw new CloudFallbackBlockedError(
      `Strict mode blocked a cloud fallback (source: ${reply.inferenceSource}).`,
    );
  }
  return reply;
}
