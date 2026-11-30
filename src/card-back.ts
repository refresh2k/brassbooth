/**
 * Custom card back: the user describes the back they want, the Booth
 * generates it through the quota AI Logic image path, and the saved
 * back replaces the deck backs everywhere a back appears (tarot tab
 * and interview card pick).
 *
 * Generation mirrors Plaque & Torch's card art (same Firebase AI
 * Logic image call through this repo's quota app in `quota-app.ts`,
 * same App Check handling): it burns quota-project credit while the
 * Sprint 2 window lasts, and after the Nov 23 point-back it follows
 * `getQuotaAI()` wherever that points — this module names no project.
 * Like TTS (also quota cloud, also no birth data), generation is not
 * gated on strict mode; the prompt is the user's own typed text.
 *
 * Rendering goes through `backSrc` ONLY — both back surfaces call it,
 * so they can never disagree. It never throws: any store failure
 * falls back to the deck back and the tarot flow never breaks.
 */

import { getGenerativeModel, ResponseModality } from "firebase/ai";
import { backArt, type DeckId } from "./decks";
import { getQuotaAI, isQuotaConfigured } from "./quota-app";
import {
  getActiveBack,
  getCustomBackImage,
  type ActiveBack,
} from "./store";

/**
 * Docs-current image model (Nano Banana 2.1, AI Logic image-gen docs,
 * Nov 2026 — same model as Plaque & Torch's card art). Requires a
 * Blaze-backed project; the quota Sprint covers this window.
 */
export const CARD_BACK_IMAGE_MODEL = "gemini-nano-banana-2.1";

/** User descriptions are capped so one tap stays one small request. */
export const CARD_BACK_PROMPT_MAX = 300;

/**
 * Wrap the user's description in the fixed framing: a portrait tarot
 * card back at the deck backs' aspect (~5:8), ornate and symmetrical,
 * with a border pattern and no letters or words. Pure.
 */
export function buildCardBackPrompt(description: string): string {
  const want = description.trim().slice(0, CARD_BACK_PROMPT_MAX);
  return (
    "Portrait tarot card back illustration, tall 5:8 portrait format, " +
    "an ornate symmetrical card-back design with a decorative border " +
    `pattern${want ? `, featuring ${want}` : ""}. Flat centered ` +
    "composition filling the whole card, no letters, no words, no " +
    "numbers, no watermark."
  );
}

/**
 * Generate one card back as a data URL. Throws on any failure
 * (offline, unconfigured quota app, App Check or API failure, empty
 * image) — the caller catches and changes nothing.
 */
export async function generateCardBackImage(
  description: string,
): Promise<string> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("You're offline — reconnect to generate a card back.");
  }
  if (!isQuotaConfigured()) {
    throw new Error("Card-back generation is unavailable right now.");
  }
  const { ai } = getQuotaAI();
  const model = getGenerativeModel(ai, {
    model: CARD_BACK_IMAGE_MODEL,
    generationConfig: {
      responseModalities: [ResponseModality.IMAGE],
    },
  });
  const result = await model.generateContent(
    buildCardBackPrompt(description),
  );
  const parts = result.response.inlineDataParts() ?? [];
  const image = parts.find((p) =>
    p.inlineData?.mimeType.startsWith("image/"),
  );
  if (!image?.inlineData) {
    throw new Error("That design didn't come out — try again with different words.");
  }
  return `data:${image.inlineData.mimeType};base64,${image.inlineData.data}`;
}

/**
 * Plain user-facing generation failure. Every branch says the current
 * back is unchanged, because generation never touches stored state.
 * Pure.
 */
export function friendlyCardBackError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/offline/i.test(msg)) return msg;
  if (/429|quota|QuotaFailure|RESOURCE_EXHAUSTED/i.test(msg)) {
    return (
      "You've reached the limit for card-back designs for now — try again later. " +
      "Your current card back is unchanged."
    );
  }
  return "Couldn't generate that card back — your current card back is unchanged.";
}

export type PreviewResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

/**
 * One generation that never throws: success carries the preview URL,
 * failure carries the plain error for the Settings section. The
 * `generate` param exists for tests. Pure orchestration — touches no
 * stored state either way.
 */
export async function tryGeneratePreview(
  description: string,
  generate: (d: string) => Promise<string> = generateCardBackImage,
): Promise<PreviewResult> {
  try {
    return { ok: true, url: await generate(description) };
  } catch (err) {
    return { ok: false, error: friendlyCardBackError(err) };
  }
}

export interface BackState {
  active: ActiveBack;
  custom: string | null;
}

/**
 * Pick the back src for stored state: the custom image when it is
 * active AND present, otherwise the deck's own back. A custom-active
 * state with no image still renders the deck back. Pure.
 */
export function selectBackSrc(state: BackState, deck: DeckId): string {
  if (state.active === "custom" && state.custom) return state.custom;
  return backArt(deck);
}

/**
 * THE shared back resolution: every surface that shows a card back
 * calls this. Never throws — any store failure renders the deck back,
 * so this feature can never break the tarot flow.
 */
export async function backSrc(deck: DeckId): Promise<string> {
  try {
    const [active, custom] = await Promise.all([
      getActiveBack(),
      getCustomBackImage(),
    ]);
    return selectBackSrc({ active, custom }, deck);
  } catch {
    return backArt(deck);
  }
}
