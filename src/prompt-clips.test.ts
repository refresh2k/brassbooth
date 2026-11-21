import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./store", () => ({
  getPrefs: vi.fn(),
  savePrefs: vi.fn(),
}));

vi.mock("./quota-app", () => ({
  // Unconfigured: live TTS degrades to "unavailable" without any
  // network, so fallback delegation is observable offline.
  getQuotaAI: vi.fn(() => {
    throw new Error("not configured");
  }),
  isQuotaConfigured: vi.fn(() => false),
}));

import { getPrefs } from "./store";
import {
  clipUrlForPrompt,
  PROMPT_CLIP_FILES,
  STATIC_PROMPTS,
} from "./prompt-clips";
import { isSpeaking, speakPromptText, stopSpeech } from "./tts";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const INTERVIEW_SRC = src("interview-view.ts");
const CONTROL_SRC = src("tts-control.ts");
const TODAY_SRC = src("today-view.ts");

const EXACT_PROMPTS = [
  "When exactly were you born?",
  "Pick your fate",
  "Where were you born?",
  "What's been on your mind most lately?",
  "How are your closest relationships right now?",
  "How is work — or whatever fills your days — feeling?",
  "In a word or two, how would you describe your mood this week?",
  "Is there a decision you're circling around?",
  "What would you most want the next month to bring?",
];

function clipPath(file: string): string {
  return fileURLToPath(new URL(`../public/prompts/${file}`, import.meta.url));
}

/** Controllable stand-in for HTMLAudioElement. */
class FakeAudio {
  static last: FakeAudio | null = null;
  static mode: "ok" | "reject" | "error-event" | "blocked" = "ok";
  src: string;
  paused = true;
  ended = false;
  currentTime = 0;
  pauseCalls = 0;
  private listeners = new Map<string, Array<() => void>>();

  constructor(url: string) {
    this.src = url;
    FakeAudio.last = this;
  }

  addEventListener(type: string, fn: () => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, fn: () => void): void {
    const list = this.listeners.get(type) ?? [];
    this.listeners.set(
      type,
      list.filter((f) => f !== fn),
    );
  }

  play(): Promise<void> {
    if (FakeAudio.mode === "ok") {
      this.paused = false;
      return Promise.resolve();
    }
    if (FakeAudio.mode === "blocked") {
      const err = new Error("play() failed");
      err.name = "NotAllowedError";
      return Promise.reject(err);
    }
    if (FakeAudio.mode === "error-event") {
      // Never settles; the load failure arrives via the error event.
      return new Promise<void>(() => {
        queueMicrotask(() => {
          for (const fn of this.listeners.get("error") ?? []) fn();
        });
      });
    }
    return Promise.reject(new Error("clip failed"));
  }

  pause(): void {
    this.pauseCalls++;
    this.paused = true;
  }
}

beforeEach(() => {
  vi.mocked(getPrefs).mockResolvedValue({
    localOnly: false,
    roast: false,
    ttsMuted: false,
  });
  FakeAudio.last = null;
  FakeAudio.mode = "ok";
  vi.stubGlobal("Audio", FakeAudio);
});

afterEach(() => {
  stopSpeech();
  vi.unstubAllGlobals();
});

describe("static prompt clip map", () => {
  it("covers exactly the nine static prompts, worded verbatim", () => {
    expect(STATIC_PROMPTS).toEqual(EXACT_PROMPTS);
    expect(Object.keys(PROMPT_CLIP_FILES)).toHaveLength(9);
    for (const prompt of EXACT_PROMPTS) {
      expect(clipUrlForPrompt(prompt)).toBe(
        `/prompts/${PROMPT_CLIP_FILES[prompt]}`,
      );
    }
  });

  it("maps each prompt to a distinct, obvious clip file", () => {
    const files = Object.values(PROMPT_CLIP_FILES);
    expect(new Set(files).size).toBe(9);
    for (const file of files) {
      expect(file).toMatch(/^[a-z0-9-]+\.mp3$/);
    }
  });

  it("matches prompts exactly — near-misses stay live TTS", () => {
    expect(clipUrlForPrompt("pick your fate")).toBeNull();
    expect(clipUrlForPrompt(" Pick your fate")).toBeNull();
    expect(clipUrlForPrompt("Step right up, friend!")).toBeNull();
    expect(clipUrlForPrompt("")).toBeNull();
  });

  it("ships every mapped clip as a committed, sensibly-sized asset", () => {
    let total = 0;
    for (const prompt of EXACT_PROMPTS) {
      const file = PROMPT_CLIP_FILES[prompt];
      const path = clipPath(file);
      expect(existsSync(path), `missing clip asset: ${file}`).toBe(true);
      const size = statSync(path).size;
      expect(size, `${file} looks empty`).toBeGreaterThan(1024);
      expect(size, `${file} is too big`).toBeLessThan(500 * 1024);
      total += size;
    }
    expect(total, "all clips together are too big").toBeLessThan(2 * 1024 * 1024);
  });
});

describe("clip-first prompter", () => {
  it("plays the clip file for a static prompt, no live call", async () => {
    const result = await speakPromptText("Pick your fate");
    expect(result).toBe("spoken");
    expect(FakeAudio.last?.src).toBe("/prompts/tarot.mp3");
  });

  it("falls back to live TTS when clip playback rejects", async () => {
    FakeAudio.mode = "reject";
    // Live TTS is unconfigured in this file, so a delegated call
    // surfaces as "unavailable" — proving the fallback ran.
    await expect(speakPromptText("Pick your fate")).resolves.toBe(
      "unavailable",
    );
    expect(FakeAudio.last?.src).toBe("/prompts/tarot.mp3");
  });

  it("falls back to live TTS when the clip errors on load", async () => {
    FakeAudio.mode = "error-event";
    await expect(
      speakPromptText("Where were you born?"),
    ).resolves.toBe("unavailable");
  });

  it("uses live TTS for text with no clip", async () => {
    await expect(
      speakPromptText("A brand-new question, never recorded."),
    ).resolves.toBe("unavailable");
    expect(FakeAudio.last).toBeNull();
  });

  it("surfaces autoplay blocks as Listen instead of burning quota", async () => {
    FakeAudio.mode = "blocked";
    await expect(speakPromptText("Pick your fate")).resolves.toBe("blocked");
  });

  it("never throws and never blocks", async () => {
    vi.mocked(getPrefs).mockRejectedValueOnce(new Error("no idb"));
    await expect(speakPromptText("Pick your fate")).resolves.toBe("failed");
  });
});

describe("mute/stop on clip playback", () => {
  it("stays silent when muted and never touches audio", async () => {
    vi.mocked(getPrefs).mockResolvedValue({
      localOnly: false,
      roast: false,
      ttsMuted: true,
    });
    await expect(speakPromptText("Pick your fate")).resolves.toBe("skipped");
    expect(FakeAudio.last).toBeNull();
  });

  it("reports speaking during clip playback and stops on demand", async () => {
    expect(isSpeaking()).toBe(false);
    await speakPromptText("Pick your fate");
    expect(isSpeaking()).toBe(true);
    stopSpeech();
    expect(FakeAudio.last?.pauseCalls).toBe(1);
    expect(FakeAudio.last?.currentTime).toBe(0);
    expect(isSpeaking()).toBe(false);
  });
});

describe("interview clip wiring", () => {
  it("routes interview speech through the clip-first prompter", () => {
    expect(INTERVIEW_SRC).toContain("speakImpl: speakPromptText");
    expect(INTERVIEW_SRC).toContain("tts.speak(step.prompt)");
  });

  it("keeps quips on the same handle (dynamic text stays live)", () => {
    expect(INTERVIEW_SRC).toContain("tts.speak(text)");
  });

  it("lets the control replay/unmute through the injected engine", () => {
    expect(CONTROL_SRC).toContain("speakImpl");
    expect(CONTROL_SRC).toContain("opts.speakImpl ?? speakText");
  });

  it("leaves the Today reading on default live TTS", () => {
    expect(TODAY_SRC).toContain("mountTtsControl");
    expect(TODAY_SRC).not.toContain("speakImpl");
  });
});
