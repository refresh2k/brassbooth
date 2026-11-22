import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DROP_QUIET_READS,
  DROP_SPEECH_GRACE_MS,
  nextDropQuietReads,
  shouldDropAfterSpeak,
} from "./interview-view";
import { speakPromptText, speakText, type SpeakResult } from "./tts";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const INTERVIEW_SRC = src("interview-view.ts");
const TTS_SRC = src("tts.ts");

/** Slice one function body out of a source file for ordering checks. */
function fnBody(source: string, startMarker: string, endMarker?: string): string {
  const start = source.indexOf(startMarker);
  if (!endMarker) return source.slice(start);
  const end = source.indexOf(endMarker, start);
  return source.slice(start, end);
}

const SPEAK_FN = fnBody(
  INTERVIEW_SRC,
  "async function speakQuipWhenQuiet",
  "async function watchDropEnd",
);
const WATCH_FN = fnBody(
  INTERVIEW_SRC,
  "async function watchDropEnd",
  "function dismissDrop",
);
const KICK_FN = fnBody(
  INTERVIEW_SRC,
  "async function kickBatch",
  "async function submitOpen",
);
const PROMPT_FN = fnBody(
  TTS_SRC,
  "export async function speakPromptText",
  "export async function speakText",
);
const SPEAK_TEXT_FN = fnBody(TTS_SRC, "export async function speakText");

describe("drop follows speech already playing", () => {
  it("drops for spoken playback even when the batch died during synthesis", () => {
    // The reported bug: the voice keeps playing after the token moves
    // on, so a stale token must not suppress the drop.
    expect(
      shouldDropAfterSpeak({
        result: "spoken",
        token: 6,
        replyToken: 7,
        connected: true,
      }),
    ).toBe(true);
  });

  it("still drops when the batch is current", () => {
    expect(
      shouldDropAfterSpeak({
        result: "spoken",
        token: 7,
        replyToken: 7,
        connected: true,
      }),
    ).toBe(true);
  });

  it("never drops when speech never started", () => {
    const silent: SpeakResult[] = ["blocked", "failed", "skipped", "unavailable"];
    for (const result of silent) {
      expect(
        shouldDropAfterSpeak({
          result,
          token: 7,
          replyToken: 7,
          connected: true,
        }),
      ).toBe(false);
    }
  });

  it("never drops after the interview view unmounted", () => {
    expect(
      shouldDropAfterSpeak({
        result: "spoken",
        token: 7,
        replyToken: 7,
        connected: false,
      }),
    ).toBe(false);
  });

  it("watches from the drop-time token so a stale batch can't flash-dismiss", () => {
    // Judging the live drop by the dead batch token would dismiss the
    // float the same tick it appears — voice without a drop again.
    expect(SPEAK_FN).toContain("watchDropEnd(float, text, replyToken)");
  });
});

describe("drop survives a slow audio start", () => {
  it("counts one quiet blip without ending the drop", () => {
    expect(nextDropQuietReads(false, 0)).toBe(1);
    expect(nextDropQuietReads(false, 0)).toBeLessThan(DROP_QUIET_READS);
  });

  it("resets the count while speech plays", () => {
    expect(nextDropQuietReads(true, 1)).toBe(0);
    expect(nextDropQuietReads(true, 0)).toBe(0);
  });

  it("ends the drop only on consecutive quiet reads (delayed playback)", () => {
    // Mocked slow-start tape: a quiet blip right after play()
    // resolves, then speech, a mid-speech blip, more speech, then the
    // real end. The drop must survive every poll but the last.
    const speaking: boolean[] = [false, true, true, false, true, false, false];
    let quietReads = 0;
    speaking.forEach((poll, i) => {
      quietReads = nextDropQuietReads(poll, quietReads);
      const done = quietReads >= DROP_QUIET_READS;
      if (i < speaking.length - 1) expect(done).toBe(false);
      else expect(done).toBe(true);
    });
  });

  it("gives the drop a grace period before the first speech poll", () => {
    expect(WATCH_FN).toContain("DROP_SPEECH_GRACE_MS");
    expect(WATCH_FN).toContain("nextDropQuietReads");
    expect(WATCH_FN).toContain("DROP_QUIET_READS");
    // The grace sleep runs before any poll can dismiss the float.
    const graceAt = WATCH_FN.indexOf("DROP_SPEECH_GRACE_MS");
    const pollAt = WATCH_FN.indexOf("nextDropQuietReads");
    expect(graceAt).toBeGreaterThan(-1);
    expect(pollAt).toBeGreaterThan(-1);
    expect(graceAt).toBeLessThan(pollAt);
  });

  it("keeps the grace and the quiet threshold sane", () => {
    // Long enough to cover a slow phone start, short enough that the
    // drop still comes down promptly when speech truly ends.
    expect(DROP_SPEECH_GRACE_MS).toBeGreaterThanOrEqual(500);
    expect(DROP_SPEECH_GRACE_MS).toBeLessThanOrEqual(2000);
    expect(DROP_QUIET_READS).toBeGreaterThanOrEqual(2);
  });
});

describe("hidden page stays silent and drop-free", () => {
  it("never starts live speech while hidden", async () => {
    const g = globalThis as Record<string, unknown>;
    const prev = g["document"];
    g["document"] = { hidden: true };
    try {
      await expect(speakText("Step right up!")).resolves.toBe("skipped");
    } finally {
      if (prev === undefined) delete g["document"];
      else g["document"] = prev;
    }
  });

  it("never starts prompt clips while hidden", async () => {
    const g = globalThis as Record<string, unknown>;
    const prev = g["document"];
    g["document"] = { hidden: true };
    try {
      await expect(speakPromptText("Step right up!")).resolves.toBe("skipped");
    } finally {
      if (prev === undefined) delete g["document"];
      else g["document"] = prev;
    }
  });

  it("gates both speech engines on visibility, before any audio or quota work", () => {
    for (const fn of [PROMPT_FN, SPEAK_TEXT_FN]) {
      expect(fn).toContain("document.hidden");
      expect(fn).toContain('return "skipped"');
      // The visibility check runs before prefs, clips, and synthesis.
      const hiddenAt = fn.indexOf("document.hidden");
      expect(hiddenAt).toBeLessThan(fn.indexOf("getPrefs()"));
    }
    expect(PROMPT_FN.indexOf("document.hidden")).toBeLessThan(
      PROMPT_FN.indexOf("clipUrlForPrompt"),
    );
  });

  it("checks visibility along the whole quip path, not just at entry", () => {
    // Entry, the quiet-wait loop, the pre-speak re-gate, and the
    // post-speak drop: hiding at any point kills speech and the drop.
    const hits = SPEAK_FN.split("document.hidden").length - 1;
    expect(hits).toBeGreaterThanOrEqual(3);
  });

  it("cancels just-started playback when the page hid mid-synthesis", () => {
    expect(SPEAK_FN).toContain("stopSpeech()");
  });
});

describe("reply is still saved in every case", () => {
  it("saves the reply turn before delivery is attempted", () => {
    const savedAt = KICK_FN.indexOf("addTurn");
    const speakAt = KICK_FN.indexOf("speakQuipWhenQuiet");
    expect(savedAt).toBeGreaterThan(-1);
    expect(speakAt).toBeGreaterThan(-1);
    expect(savedAt).toBeLessThan(speakAt);
    expect(KICK_FN).toContain('role: "reply"');
  });
});
