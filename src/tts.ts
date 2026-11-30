/**
 * Brassmaster voice: Gemini TTS via Firebase AI Logic.
 *
 * Speech synthesis runs against the live project through the second
 * FirebaseApp in `quota-app.ts` (the Sprint 2 quota project that
 * used to serve TTS was deleted Nov 23, 2026 — see
 * `TTS-POINTBACK.md`). Text generation is untouched.
 *
 * Voice: Fenrir (excitable prebuilt voice) directed as a theatrical
 * carnival ringmaster. Unary `generateContent` returns a complete
 * WAV; playback is one HTMLAudioElement so stop/mute is trivial.
 * Every fresh clip is saved to the persistent replay cache in
 * `tts-cache.ts` — replays never re-synthesize, across tabs and visits.
 *
 * TTS NEVER blocks a reading: `speakText` never throws — every
 * failure path returns a `SpeakResult` and the caller shows a short
 * note while the text keeps working.
 */

import {
  getGenerativeModel,
  ResponseModality,
  type TextPart,
} from "firebase/ai";
import { getQuotaAI, isQuotaConfigured } from "./quota-app";
import { clipUrlForPrompt } from "./prompt-clips";
import { getPrefs } from "./store";
import { ttsCacheGet, ttsCachePut } from "./tts-cache";

/**
 * Stable TTS model (verified against the AI Logic model docs Nov 20,
 * 2026). Do NOT use `gemini-3.1-flash-tts-preview` — shut down Nov 17.
 */
export const TTS_MODEL = "gemini-3.8-flash-tts";
/** Excitable showman voice for the Brassmaster. No picker UI. */
export const BRASSMASTER_VOICE = "Fenrir";
export const TTS_LANGUAGE = "en-US";
export const BRASSMASTER_STYLE =
  "theatrical carnival ringmaster, warm and playful, with a wink of booth-showman charm";

/** Verbatim transcript plus the Brassmaster delivery direction. Pure. */
export function buildTtsPart(text: string): TextPart {
  return {
    type: "text",
    text,
    speechMetadata: { style: BRASSMASTER_STYLE },
  };
}

/** Base64 audio bytes from an inline-data part. Pure. */
export function base64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

/**
 * Prepend a standard 44-byte RIFF header to headerless 24 kHz mono
 * 16-bit PCM (the streaming chunk format), making it playable as
 * WAV. Unary responses already arrive as WAV and skip this. Pure.
 */
export function pcmToWavBytes(
  pcm: Uint8Array,
  sampleRate = 24000,
): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const channels = 1;
  const bitsPerSample = 16;
  const writeString = (offset: number, s: string): void => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };
  writeString(0, "RIFF");
  view.setUint32(4, 36 + pcm.byteLength, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, (sampleRate * channels * bitsPerSample) / 8, true);
  view.setUint16(32, (channels * bitsPerSample) / 8, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, "data");
  view.setUint32(40, pcm.byteLength, true);
  const out = new Uint8Array(44 + pcm.byteLength);
  out.set(new Uint8Array(header), 0);
  out.set(pcm, 44);
  return out;
}

export type SpeakResult =
  | "spoken"
  | "skipped"
  | "unavailable"
  | "blocked"
  | "failed";

/**
 * Liveness probe for a speak call: the owning view's plate is still
 * mounted. A stale call (the seeker left for another tab while
 * synthesis ran) resolves `"skipped"` without playing — it never
 * cuts another view's audio and never voices a departed plate.
 */
export interface SpeakOptions {
  isLive?: () => boolean;
}

/** False only when a probe is present and reports the view gone. Pure. */
function stillLive(opts: SpeakOptions): boolean {
  return !opts.isLive || opts.isLive();
}

/**
 * Short user-facing note for a result. Success and intentional
 * skips show nothing; every failure keeps the text reading working.
 * Pure.
 */
export function ttsStatusMessage(result: SpeakResult): string {
  switch (result) {
    case "spoken":
    case "skipped":
      return "";
    case "unavailable":
      return "The voice isn't available right now — you can still read everything.";
    case "blocked":
      return "Tap Listen to hear the Brassmaster.";
    case "failed":
      return "The voice didn't load — you can still read everything.";
  }
}

let current: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
let lastText = "";
let lastWav: Uint8Array | null = null;

/**
 * Voice generation tag for the persistent replay cache: a model or
 * voice change replays nothing recorded under the old voice. Pure.
 */
function ttsTag(): string {
  return `${TTS_MODEL}|${BRASSMASTER_VOICE}|${TTS_LANGUAGE}`;
}

/** True while the Brassmaster is audibly speaking. */
export function isSpeaking(): boolean {
  return current !== null && !current.paused && !current.ended;
}

/**
 * Live playback position for the sentence highlight: the current
 * time and duration of whatever the Brassmaster is saying. Null
 * whenever he is idle (muted, blocked, stopped, finished, or the
 * duration is not known yet), so the glow clears instead of
 * freezing mid-reading.
 */
export function speechProgress(): {
  currentTime: number;
  duration: number;
} | null {
  if (!isSpeaking() || !current) return null;
  const { currentTime, duration } = current;
  if (!Number.isFinite(currentTime) || !Number.isFinite(duration)) return null;
  if (duration <= 0 || currentTime < 0) return null;
  return { currentTime, duration };
}

/**
 * Background TTS warm-up: synthesize `text` into the replay cache
 * without playing it, so a later `speakText` of the same text starts
 * instantly instead of synthesizing on the plate. The entry warm-up
 * calls this for the pre-generated horoscope while the seeker is
 * still on the Tarot page. Never plays, never interrupts current
 * audio, never throws: every failure resolves false and the later
 * speak simply synthesizes live, as it does today.
 */
export async function prewarmTts(text: string): Promise<boolean> {
  try {
    const prefs = await getPrefs();
    if (prefs.ttsMuted) return false;
    if (text.trim().length === 0) return false;
    // Already cached: the later speak replays it with no synthesis.
    if (text === lastText && lastWav) return true;
    // Saved voice from an earlier visit: warm the replay slot with
    // no synthesis, so the later speak starts instantly.
    try {
      const saved = await ttsCacheGet(text, ttsTag());
      if (saved) {
        lastText = text;
        lastWav = saved;
        return true;
      }
    } catch {
      // Cache unreadable: synthesize below, as if it were empty.
    }
    if (!isQuotaConfigured()) return false;
    try {
      const wav = await synthesize(text);
      lastText = text;
      lastWav = wav;
      // Saved for every later replay — replays never re-synthesize.
      await ttsCachePut(text, ttsTag(), wav);
      return true;
    } catch {
      return false;
    }
  } catch {
    // Prefs/store failures (private mode, headless): the later
    // speak degrades on its own path, as it does today.
    return false;
  }
}

/** Silence the Brassmaster. Safe to call when idle or headless. */
export function stopSpeech(): void {
  if (current) {
    current.pause();
    current.currentTime = 0;
  }
}

function playWav(wav: Uint8Array): Promise<void> {
  stopSpeech();
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = null;
  }
  // Copy into a fresh ArrayBuffer: `wav` may be a view over a
  // larger buffer and Blob keeps the whole backing store.
  const bytes = new Uint8Array(wav.byteLength);
  bytes.set(wav);
  currentUrl = URL.createObjectURL(
    new Blob([bytes.buffer], { type: "audio/wav" }),
  );
  current = new Audio(currentUrl);
  return current.play();
}

/**
 * Play a same-origin static file through the shared element, so
 * `isSpeaking`/`stopSpeech` treat clips exactly like live speech. A
 * missing or undecodable file rejects (the `error` listener catches
 * load failures that `play()` alone would miss), and the caller
 * falls back to live TTS.
 */
function playClipFile(url: string): Promise<void> {
  stopSpeech();
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl);
    currentUrl = null;
  }
  const el = new Audio(url);
  current = el;
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      el.removeEventListener("error", onError);
      fn();
    };
    const onError = (): void => done(() => reject(new Error("clip failed")));
    el.addEventListener("error", onError);
    el.play().then(
      () => done(resolve),
      (err: unknown) => done(() => reject(err)),
    );
  });
}

async function synthesize(text: string): Promise<Uint8Array> {
  const { ai } = getQuotaAI();
  const model = getGenerativeModel(ai, {
    model: TTS_MODEL,
    generationConfig: {
      responseModalities: [ResponseModality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: BRASSMASTER_VOICE },
        },
        languageCode: TTS_LANGUAGE,
      },
    },
  });
  const result = await model.generateContent([buildTtsPart(text)]);
  const parts = result.response.inlineDataParts() ?? [];
  const audio = parts.find((p) => p.inlineData?.data);
  if (!audio?.inlineData) {
    throw new Error("TTS response carried no audio.");
  }
  const raw = base64ToBytes(audio.inlineData.data);
  // Unary responses arrive as complete WAV; PCM (streaming shape)
  // gets a RIFF header so plain playback works either way.
  return /wav/i.test(audio.inlineData.mimeType)
    ? raw
    : pcmToWavBytes(raw);
}

/**
 * Speak an interview prompt: play its pre-recorded clip when one
 * exists, otherwise synthesize it live. A clip that fails to load
 * or play falls back to live TTS for that prompt — the interview
 * never goes silent and never blocks. Never throws. While the page
 * is hidden, nothing starts: an intentional silent skip.
 */
export async function speakPromptText(
  text: string,
  opts: SpeakOptions = {},
): Promise<SpeakResult> {
  // Nobody is looking: never start speech to a hidden page — not a
  // clip, not synthesis. The caller treats it as a silent skip.
  if (typeof document !== "undefined" && document.hidden) return "skipped";
  const url = clipUrlForPrompt(text);
  if (!url) return speakText(text, opts);
  try {
    const prefs = await getPrefs();
    // The view left during the prefs read: touch nothing — no stop
    // (that audio is another plate's), just a silent skip.
    if (!stillLive(opts)) return "skipped";
    if (prefs.ttsMuted) {
      stopSpeech();
      return "skipped";
    }
    if (text.trim().length === 0) return "skipped";
    if (typeof Audio === "undefined") return "failed";
    try {
      await playClipFile(url);
      return "spoken";
    } catch (err) {
      // Autoplay policy: the clip is ready, the browser wants a tap
      // first — surface Listen, don't burn quota on a live call.
      // Play rejections are DOMExceptions, so match by name.
      const name =
        typeof err === "object" && err !== null && "name" in err
          ? String((err as { name: unknown }).name)
          : "";
      if (/notallowed|play\(\)/i.test(name)) {
        return "blocked";
      }
      return speakText(text, opts);
    }
  } catch {
    return "failed";
  }
}

/**
 * Speak `text` aloud unless muted or the page is hidden. Never
 * throws and never blocks the caller: every outcome, including
 * quota errors and headless playback, folds into the returned
 * `SpeakResult`.
 */
export async function speakText(
  text: string,
  opts: SpeakOptions = {},
): Promise<SpeakResult> {
  try {
    // Nobody is looking: never start speech to a hidden page — no
    // quota burn, no audio element, just a silent skip.
    if (typeof document !== "undefined" && document.hidden) return "skipped";
    const prefs = await getPrefs();
    // The view left during the prefs read: touch nothing — no stop
    // (that audio is another plate's), just a silent skip.
    if (!stillLive(opts)) return "skipped";
    if (prefs.ttsMuted) {
      stopSpeech();
      return "skipped";
    }
    if (text.trim().length === 0) return "skipped";
    if (typeof Audio === "undefined") return "failed";
    if (text === lastText && lastWav) {
      try {
        await playWav(lastWav);
        return "spoken";
      } catch {
        return "blocked";
      }
    }
    // Saved voice from an earlier play: replay it with no synthesis.
    try {
      const saved = await ttsCacheGet(text, ttsTag());
      if (saved) {
        // The view left during the cache read: same rule as the
        // prefs read — touch nothing, just a silent skip.
        if (!stillLive(opts)) return "skipped";
        lastText = text;
        lastWav = saved;
        try {
          await playWav(saved);
          return "spoken";
        } catch {
          return "blocked";
        }
      }
    } catch {
      // Cache unreadable: synthesize below, as if it were empty.
    }
    if (!isQuotaConfigured()) return "unavailable";
    try {
      const wav = await synthesize(text);
      // Fresh audio is saved first: even a plate the seeker already
      // left never costs quota twice for this text.
      try {
        await ttsCachePut(text, ttsTag(), wav);
      } catch {
        // Cache unwritable: playback still works from memory.
      }
      // Navigated mid-synthesis: abandon the fresh audio — playing it
      // would voice this plate's text over the next tab (and the
      // Oracle stage would dance to it). Never cuts current playback.
      if (!stillLive(opts)) return "skipped";
      lastText = text;
      lastWav = wav;
      await playWav(wav);
      return "spoken";
    } catch (err) {
      // Autoplay policy: audio is synthesized and cached, but the
      // browser wants a tap first. Anything else is a real failure.
      if (err instanceof Error && /notallowed|play\(\)/i.test(err.name)) {
        return "blocked";
      }
      return "failed";
    }
  } catch {
    // Prefs/store failures (private mode, headless): TTS degrades,
    // the reading stands.
    return "failed";
  }
}
