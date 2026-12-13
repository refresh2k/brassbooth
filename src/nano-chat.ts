/**
 * On-device-first chat for the Brass Booth port.
 *
 * The port has no cloud SDK: the on-device path talks to the
 * browser's built-in model directly through the Prompt API
 * (probed by `./nano`), and the remote path goes to the Booth's
 * own model on the home Jetson through the site shim
 * (`./model-backend`). The response's `inferenceSource` drives the
 * ON_DEVICE / IN_CLOUD badges exactly as before.
 */

import {
  checkNanoAvailability,
  CloudFallbackBlockedError,
  DeviceUnavailableError,
} from "./nano";
import { jetsonChat } from "./model-backend";

export interface NanoReply {
  text: string;
  inferenceSource: string;
}

/**
 * A prompt part: plain text, or an image carried as base64 inline
 * data (the shape the palm view builds from a camera shot).
 */
export type NanoPart =
  | string
  | {
      text?: string;
      inlineData?: { mimeType: string; data: string };
      type?: string;
    };

interface PromptContentPart {
  type: "text" | "image";
  value: string | ImageBitmap;
}

async function toPromptContent(parts: NanoPart[]): Promise<PromptContentPart[]> {
  const out: PromptContentPart[] = [];
  for (const part of parts) {
    if (typeof part === "string") {
      out.push({ type: "text", value: part });
      continue;
    }
    if (part && typeof part === "object") {
      if (typeof part.text === "string") {
        out.push({ type: "text", value: part.text });
        continue;
      }
      const inline = part.inlineData;
      if (inline && typeof inline.data === "string") {
        const blob = await (
          await fetch(`data:${inline.mimeType};base64,${inline.data}`)
        ).blob();
        const bitmap = await createImageBitmap(blob);
        out.push({ type: "image", value: bitmap });
        continue;
      }
    }
    throw new DeviceUnavailableError(
      "unavailable",
      "A prompt part could not be prepared for the on-device model",
    );
  }
  return out;
}

/**
 * Run one prompt on the browser's built-in model. Throws
 * DeviceUnavailableError when no on-device API exists or cannot
 * take the input — callers decide what that means; nothing here
 * ever falls back to a remote model silently.
 */
async function devicePrompt(parts: NanoPart[]): Promise<string> {
  const content = await toPromptContent(parts);
  const hasImage = content.some((c) => c.type === "image");

  const LM = (globalThis as Record<string, unknown>).LanguageModel as
    | {
        create?: (opts?: unknown) => Promise<{
          prompt: (input: unknown) => Promise<unknown>;
          destroy?: () => void;
        }>;
      }
    | undefined;
  if (LM && typeof LM.create === "function") {
    const session = await LM.create(
      hasImage ? { expectedInputs: [{ type: "image" }] } : undefined,
    );
    try {
      const reply = await session.prompt([{ role: "user", content }]);
      return String(reply).trim();
    } finally {
      session.destroy?.();
    }
  }

  const legacy = (
    (globalThis as Record<string, unknown>).ai as
      | { languageModel?: { create?: () => Promise<{
          prompt: (input: unknown) => Promise<unknown>;
          destroy?: () => void;
        }> } }
      | undefined
  )?.languageModel;
  if (legacy && typeof legacy.create === "function") {
    if (hasImage) {
      throw new DeviceUnavailableError(
        "unavailable",
        "The legacy on-device API cannot take images",
      );
    }
    const session = await legacy.create();
    try {
      const text = content.map((c) => String(c.value)).join("\n");
      const reply = await session.prompt(text);
      return String(reply).trim();
    } finally {
      session.destroy?.();
    }
  }

  throw new DeviceUnavailableError(
    "unavailable",
    "No on-device language model API found in this browser",
  );
}

/**
 * One single-turn prompt, on-device first. When this device has a
 * built-in model the reply runs there; otherwise the prompt goes
 * to the Booth's Jetson through the site shim. With `localOnly`
 * set the call is strict: on-device or it throws, exactly the
 * promise "keep everything on this device" makes.
 */
export async function askNano(
  prompt: string,
  localOnly: boolean,
): Promise<NanoReply> {
  if (localOnly) return askNanoStrict(prompt);
  const availability = await checkNanoAvailability();
  if (availability.status === "available") {
    try {
      const text = await devicePrompt([prompt]);
      if (text) return { text, inferenceSource: "on_device" };
    } catch {
      // The device model was probed as available but failed to
      // answer — fall through to the Booth's model rather than
      // failing the reading.
    }
  }
  const reply = await jetsonChat(prompt);
  return { text: reply.text, inferenceSource: "in_cloud" };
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
 * Enforced client-side, fails closed: refuse before any call
 * unless the built-in model reports available, and run the prompt
 * locally — there is no remote path in this function at all.
 */
export async function askNanoStrict(prompt: string): Promise<NanoReply> {
  return askNanoStrictParts([prompt]);
}

/** Strict on-device call with multimodal parts (text + image). */
export async function askNanoStrictParts(
  parts: NanoPart[],
): Promise<NanoReply> {
  const availability = await checkNanoAvailability();
  if (availability.status !== "available") {
    console.warn(
      "[brass-booth] on-device model unavailable:",
      availability.status,
      availability.detail,
    );
    throw new DeviceUnavailableError(availability.status, availability.detail);
  }
  const text = await devicePrompt(parts);
  if (!text) {
    throw new DeviceUnavailableError(
      availability.status,
      "The on-device model returned an empty reply",
    );
  }
  return { text, inferenceSource: "on_device" };
}
