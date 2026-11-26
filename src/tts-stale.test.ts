import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

// Stale-speech regression: a reading that finishes generating AFTER
// the seeker leaves for another tab must never speak. Routes share
// one #view (main.ts swaps innerHTML), so the old view's async
// landing still runs — without a liveness gate its TTS starts over
// the new tab, and the Brassmaster stage (global isSpeaking poller)
// animates for the wrong script.

// SDK + store boundaries mocked: synthesis resolves from a canned
// response, prefs always unmuted, quota always configured.
vi.mock("firebase/ai", () => ({
  getGenerativeModel: vi.fn(),
  ResponseModality: { AUDIO: "AUDIO" },
}));

vi.mock("./quota-app", () => ({
  getQuotaAI: vi.fn(() => ({ ai: { mocked: true } })),
  isQuotaConfigured: vi.fn(() => true),
}));

vi.mock("./store", () => ({
  getPrefs: vi.fn(async () => ({
    localOnly: false,
    roast: false,
    ttsMuted: false,
  })),
}));

import { getGenerativeModel } from "firebase/ai";
import { speakText, stopSpeech } from "./tts";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const TTS_SRC = src("tts.ts");
const CONTROL_SRC = src("tts-control.ts");
const TODAY_SRC = src("today-view.ts");
const OUIJA_VIEW = src("ouija-view.ts");

const genMock = getGenerativeModel as unknown as Mock;

// Minimal Audio stand-in: records every playback start. play()
// resolves like a real element whose autoplay was allowed.
const played: FakeAudio[] = [];

class FakeAudio {
  paused = true;
  ended = false;
  currentTime = 0;
  readonly src: string;
  constructor(src: string) {
    this.src = src;
  }
  play(): Promise<void> {
    this.paused = false;
    played.push(this);
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
  addEventListener(): void {}
  removeEventListener(): void {}
}

vi.stubGlobal("Audio", FakeAudio);
if (typeof URL !== "undefined") {
  URL.createObjectURL = () => "blob:fake-audio";
  URL.revokeObjectURL = () => {};
}

function wavResponse(): unknown {
  return {
    response: {
      inlineDataParts: () => [
        {
          inlineData: {
            mimeType: "audio/wav",
            data: Buffer.from("fake-wav-bytes").toString("base64"),
          },
        },
      ],
    },
  };
}

function deferred<T>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

async function waitForSynthesis(): Promise<void> {
  for (let i = 0; i < 200 && genMock.mock.calls.length === 0; i++) {
    await new Promise((r) => setTimeout(r, 5));
  }
  expect(genMock).toHaveBeenCalled();
}

beforeEach(() => {
  played.length = 0;
  genMock.mockReset();
  genMock.mockReturnValue({ generateContent: async () => wavResponse() });
});

afterEach(() => {
  stopSpeech();
});

describe("stale speech never plays", () => {
  it("speaks when the owning view stays mounted", async () => {
    await expect(
      speakText("First hello from the booth", { isLive: () => true }),
    ).resolves.toBe("spoken");
    expect(played.length).toBe(1);
  });

  it("skips synthesis entirely when the view is already gone", async () => {
    await expect(
      speakText("Dead on arrival reading", { isLive: () => false }),
    ).resolves.toBe("skipped");
    // No quota burn: the model was never even constructed.
    expect(genMock).not.toHaveBeenCalled();
    expect(played.length).toBe(0);
  });

  it("abandons fresh audio when the view leaves mid-synthesis", async () => {
    // The reported bug: Today synthesis lands after the seeker
    // tapped Oracle. The audio must die silently — never voice the
    // Today script over the Oracle tab.
    const live = { v: true };
    const gate = deferred<unknown>();
    genMock.mockReturnValue({ generateContent: () => gate.promise });
    const pending = speakText("Mid synthesis goodbye", {
      isLive: () => live.v,
    });
    await waitForSynthesis();
    live.v = false;
    gate.resolve(wavResponse());
    await expect(pending).resolves.toBe("skipped");
    expect(played.length).toBe(0);
  });

  it("abandoning never cuts another plate's playback", async () => {
    await expect(
      speakText("Now playing on this tab", { isLive: () => true }),
    ).resolves.toBe("spoken");
    expect(played.length).toBe(1);
    const current = played[0];
    expect(current.paused).toBe(false);
    await expect(
      speakText("Late landing from the last tab", { isLive: () => false }),
    ).resolves.toBe("skipped");
    expect(current.paused).toBe(false);
  });
});

describe("stale-speech wiring pins", () => {
  it("re-gates liveness after synthesis, before playback", () => {
    const fn = TTS_SRC.slice(TTS_SRC.indexOf("export async function speakText"));
    const synthToPlay = fn.slice(
      fn.indexOf("await synthesize(text)"),
      fn.indexOf("await playWav(wav)"),
    );
    expect(synthToPlay).toContain("stillLive(opts)");
    expect(synthToPlay).toContain('return "skipped"');
  });

  it("re-gates liveness after the prefs read, before any stop", () => {
    const fn = TTS_SRC.slice(TTS_SRC.indexOf("export async function speakText"));
    const prefsToMuted = fn.slice(
      fn.indexOf("await getPrefs()"),
      fn.indexOf("if (prefs.ttsMuted)"),
    );
    expect(prefsToMuted).toContain("stillLive(opts)");
  });

  it("control refuses detached speaks and probes liveness", () => {
    expect(CONTROL_SRC).toContain(
      "if (!container.isConnected) return Promise.resolve(\"skipped\")",
    );
    expect(CONTROL_SRC).toContain("isLive: () => container.isConnected");
  });

  it("Today stays silent when its plate is detached", () => {
    const fn = TODAY_SRC.slice(TODAY_SRC.indexOf("function showReading"));
    expect(fn.slice(0, fn.indexOf("tts.speak(clean)"))).toContain(
      "if (!text.isConnected) return;",
    );
  });

  it("Oracle drops a late answer when its plate is detached", () => {
    expect(OUIJA_VIEW).toContain(
      "if (token !== runToken || !spelled.isConnected) return;",
    );
  });
});
