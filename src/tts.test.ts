import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  TTS_PROJECT_ID,
  getQuotaAI,
  isQuotaConfigured,
} from "./quota-app";
import {
  BRASSMASTER_VOICE,
  TTS_MODEL,
  base64ToBytes,
  buildTtsPart,
  isSpeaking,
  pcmToWavBytes,
  prewarmTts,
  speakText,
  stopSpeech,
  ttsStatusMessage,
} from "./tts";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const TTS_SRC = src("tts.ts");
const QUOTA_SRC = src("quota-app.ts");
const CONTROL_SRC = src("tts-control.ts");

/** Strip comments so assertions check code, not prose. */
function code(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}
const TODAY_SRC = src("today-view.ts");
const INTERVIEW_SRC = src("interview-view.ts");
const STORE_SRC = src("store.ts");
const STYLE = src("style.css");

describe("quota project wiring", () => {
  it("uses a second FirebaseApp on the live project (quota window over)", () => {
    expect(TTS_PROJECT_ID).toBe("local-sky-horoscope");
    expect(isQuotaConfigured()).toBe(true);
    const { app, ai } = getQuotaAI();
    expect(app.options.projectId).toBe("local-sky-horoscope");
    expect(app.name).toBe("quota");
    expect(ai).toBeDefined();
  });

  it("reads config from the live env vars, never hard-coded", () => {
    expect(QUOTA_SRC).toContain("VITE_FIREBASE_API_KEY");
    expect(QUOTA_SRC).toContain("VITE_FIREBASE_PROJECT_ID");
    expect(QUOTA_SRC).not.toContain("quota-firebase-config.json");
    expect(QUOTA_SRC).not.toContain("fbailogic26vrt-3063");
    expect(QUOTA_SRC).not.toContain("AIzaSyBhihsAO5SSpV6pZXUv0l3lC_Vpms2VOqw");
    expect(TTS_SRC).not.toContain("AIzaSyBhihsAO5SSpV6pZXUv0l3lC_Vpms2VOqw");
  });

  it("leaves the default app module owning text generation", () => {
    // TTS goes through the quota handle only; tts.ts never imports
    // the default app module directly.
    expect(TTS_SRC).toContain("getQuotaAI");
    expect(TTS_SRC).not.toContain("getFirebase");
    expect(src("firebase.ts")).toContain("VITE_FIREBASE_PROJECT_ID");
  });
});

describe("Brassmaster voice selection", () => {
  it("uses the stable TTS model, not the shut-down preview", () => {
    expect(TTS_MODEL).toBe("gemini-3.8-flash-tts");
    expect(code(TTS_SRC)).not.toContain("gemini-3.1-flash-tts-preview");
  });

  it("picks one characterful showman voice, no picker UI", () => {
    expect(BRASSMASTER_VOICE).toBe("Fenrir");
    expect(TTS_SRC).toContain("ResponseModality.AUDIO");
    expect(code(CONTROL_SRC).toLowerCase()).not.toContain("voice picker");
    expect(code(CONTROL_SRC)).not.toContain("<select");
  });

  it("sends the verbatim text with ringmaster direction", () => {
    const part = buildTtsPart("Step right up!");
    expect(part.type).toBe("text");
    expect(part.text).toBe("Step right up!");
    expect(part.speechMetadata?.style).toMatch(/ringmaster|showman/i);
  });
});

describe("audio byte helpers", () => {
  it("decodes base64 audio bytes", () => {
    const bytes = base64ToBytes("aGVsbG8=");
    expect(Array.from(bytes)).toEqual([104, 101, 108, 108, 111]);
    expect(base64ToBytes("").byteLength).toBe(0);
  });

  it("builds a valid 44-byte RIFF header around PCM", () => {
    const pcm = new Uint8Array([1, 2, 3, 4, 5, 6]);
    const wav = pcmToWavBytes(pcm);
    expect(wav.byteLength).toBe(44 + pcm.byteLength);
    const ascii = (at: number, len: number): string =>
      String.fromCharCode(...wav.slice(at, at + len));
    expect(ascii(0, 4)).toBe("RIFF");
    expect(ascii(8, 4)).toBe("WAVE");
    expect(ascii(12, 4)).toBe("fmt ");
    expect(ascii(36, 4)).toBe("data");
    const view = new DataView(wav.buffer);
    expect(view.getUint32(4, true)).toBe(36 + pcm.byteLength);
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(pcm.byteLength);
    expect(Array.from(wav.slice(44))).toEqual(Array.from(pcm));
  });
});

describe("failure fallback", () => {
  it("maps results to short clear messages, silent on success", () => {
    expect(ttsStatusMessage("spoken")).toBe("");
    expect(ttsStatusMessage("skipped")).toBe("");
    for (const r of ["unavailable", "blocked", "failed"] as const) {
      const msg = ttsStatusMessage(r);
      expect(msg.length).toBeGreaterThan(0);
      expect(msg.length).toBeLessThan(80);
    }
    expect(ttsStatusMessage("unavailable")).toContain("you can still read everything");
    expect(ttsStatusMessage("failed")).toContain("you can still read everything");
    expect(ttsStatusMessage("blocked")).toContain("Tap Listen");
  });

  it("never throws and never blocks, even without browser audio", async () => {
    expect(isSpeaking()).toBe(false);
    expect(() => stopSpeech()).not.toThrow();
    // Node has no Audio/indexedDB: the engine must still resolve,
    // never reject — the reading stands either way.
    await expect(speakText("Step right up!")).resolves.toMatch(
      /^(spoken|skipped|unavailable|blocked|failed)$/,
    );
    await expect(speakText("   ")).resolves.toBe("failed");
  });
});

describe("background TTS warm-up", () => {
  it("resolves false without browser audio or storage, never throwing", async () => {
    // Node has no Audio/indexedDB: the warm-up must still resolve,
    // never reject — the later speak degrades on its own path.
    await expect(prewarmTts("Step right up!")).resolves.toBe(false);
    await expect(prewarmTts("   ")).resolves.toBe(false);
  });

  it("synthesizes into the replay cache without playing", () => {
    const prewarm = TTS_SRC.slice(TTS_SRC.indexOf("export async function prewarmTts"));
    const body = prewarm.slice(0, prewarm.indexOf("export function stopSpeech"));
    expect(body).toContain("synthesize(text)");
    expect(body).toContain("lastText = text");
    expect(body).toContain("lastWav = wav");
    // Never plays, never interrupts: no playback call anywhere.
    expect(body).not.toContain("playWav(");
    expect(body).not.toContain("playClipFile(");
    expect(body).not.toContain("current =");
  });

  it("skips muted and empty requests before touching synthesis", () => {
    const prewarm = TTS_SRC.slice(TTS_SRC.indexOf("export async function prewarmTts"));
    const body = prewarm.slice(0, prewarm.indexOf("export function stopSpeech"));
    expect(body).toContain("if (prefs.ttsMuted) return false;");
    expect(body).toContain("if (text.trim().length === 0) return false;");
    expect(body.indexOf("ttsMuted")).toBeLessThan(
      body.indexOf("synthesize(text)"),
    );
    // The entry warm-up pre-synthesizes the horoscope voice with it.
    expect(src("entry-warmup.ts")).toContain("prewarmTts(cleanGeneratedText(reading.text))");
  });
});

describe("mute/stop control wiring", () => {
  it("mounts on the Today reading and speaks the fortune", () => {
    expect(TODAY_SRC).toContain("mountTtsControl");
    expect(TODAY_SRC).toContain("tts-slot");
    // He speaks the cleaned text on the plate — never the raw
    // reading with its stripped stage directions — so the spoken
    // words and the word glow track each other exactly.
    expect(TODAY_SRC).toContain("tts.speak(clean)");
    // Control contract: toggle persists mute, stop silences, failures
    // surface as a note — never as a thrown error.
    expect(CONTROL_SRC).toContain("ttsMuted");
    expect(CONTROL_SRC).toContain("stopSpeech");
    expect(CONTROL_SRC).toContain("ttsStatusMessage");
    expect(CONTROL_SRC).toContain("data-tts-state");
  });

  it("mounts on the interview and speaks each question", () => {
    expect(INTERVIEW_SRC).toContain("mountTtsControl");
    expect(INTERVIEW_SRC).toContain("tts-slot");
    expect(INTERVIEW_SRC).toContain("tts.speak(step.prompt)");
  });

  it("mutes via a persisted pref defaulting to sound-on", () => {
    expect(STORE_SRC).toContain("ttsMuted: boolean");
    expect(STORE_SRC).toContain(
      "{ localOnly: false, roast: false, ttsMuted: false }",
    );
    expect(TTS_SRC).toContain("prefs.ttsMuted");
  });

  it("styles the control compactly for small screens", () => {
    expect(STYLE).toContain(".tts-control");
    expect(STYLE).toContain(".tts-note");
    expect(STYLE).toContain("flex-wrap: wrap");
  });
});
