import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dropDurationForReply, shouldDropAfterSpeak } from "./interview-view";
import type { SpeakResult } from "./tts";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const INTERVIEW_SRC = src("interview-view.ts");
const CONTROL_SRC = src("tts-control.ts");
const CSS_SRC = src("style.css");

/** Slice one function body out of a source file for ordering checks. */
function fnBody(source: string, startMarker: string, endMarker: string): string {
  const start = source.indexOf(startMarker);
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
const SUBMIT_FN = fnBody(
  INTERVIEW_SRC,
  "async function submitOpen",
  "async function submitBirthMoment",
);

describe("drop fires with the voice, not the submit", () => {
  it("never drops the gif on the submit/pair path", () => {
    expect(SUBMIT_FN).not.toContain("showBrassmaster");
  });

  it("drops exactly once, in the speak path after playback starts", () => {
    // One call site in the whole file (plus the definition).
    expect(INTERVIEW_SRC.match(/showBrassmaster\(/g)).toHaveLength(2);
    expect(SPEAK_FN).toContain("showBrassmaster()");
    const dropAt = SPEAK_FN.lastIndexOf("showBrassmaster()");
    const lastGateAt = SPEAK_FN.lastIndexOf("shouldSpeakQuipReply");
    // The await matters: the drop fires after the speak RESOLVES
    // (playback started), not when the TTS request goes out.
    const speakAt = SPEAK_FN.indexOf("await tts.speak(text)");
    expect(lastGateAt).toBeGreaterThan(-1);
    expect(speakAt).toBeGreaterThan(-1);
    // Gates, then the voice, then the drop — in that order. No float
    // exists while the synthesis request is in flight.
    expect(lastGateAt).toBeLessThan(speakAt);
    expect(speakAt).toBeLessThan(dropAt);
  });

  it("never drops when speech never starts", () => {
    // Blocked, failed, or skipped: the post-speak gate returns
    // before any drop. (A batch that died during synthesis no longer
    // blocks the drop — that speech IS playing.)
    expect(SPEAK_FN).toContain("shouldDropAfterSpeak");
    const gateAt = SPEAK_FN.indexOf("shouldDropAfterSpeak");
    const dropAt = SPEAK_FN.lastIndexOf("showBrassmaster()");
    const speakAt = SPEAK_FN.indexOf("await tts.speak(text)");
    expect(speakAt).toBeGreaterThan(-1);
    expect(gateAt).toBeGreaterThan(speakAt);
    expect(gateAt).toBeLessThan(dropAt);
    expect(SPEAK_FN.slice(gateAt, dropAt)).toContain("return;");
    // A float dropped before a later failure still comes back down.
    expect(SPEAK_FN).toContain("dismissDrop(float)");
  });

  it("watches from the live token after the speak resolves", () => {
    expect(SPEAK_FN).toContain("token !== replyToken");
    expect(SPEAK_FN).toContain("root.isConnected");
    expect(SPEAK_FN).toContain("watchDropEnd(float, text, replyToken)");
    // The watch starts only after the post-speak drop, judged by the
    // token live at drop time — never the possibly-stale batch token.
    const dropAt = SPEAK_FN.lastIndexOf("showBrassmaster()");
    const watchAt = SPEAK_FN.indexOf("watchDropEnd(float, text, replyToken)");
    expect(dropAt).toBeGreaterThan(-1);
    expect(watchAt).toBeGreaterThan(dropAt);
  });
});

describe("post-speak drop gate", () => {
  it("drops when the voice started and the batch is still current", () => {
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

  it("still drops for speech already playing when the batch died during synthesis", () => {
    // The stale token must not suppress a drop for speech that is
    // already playing: if the voice is heard, the drop is seen.
    expect(
      shouldDropAfterSpeak({
        result: "spoken",
        token: 6,
        replyToken: 7,
        connected: true,
      }),
    ).toBe(true);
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
});

describe("drop stays up while the speech plays", () => {
  it("removes the float when the speech ends", () => {
    expect(WATCH_FN).toContain("isSpeaking()");
    expect(WATCH_FN).toContain("dismissDrop(float)");
  });

  it("takes the drop down on invalidation or unmount mid-speech", () => {
    expect(WATCH_FN).toContain("token !== replyToken");
    expect(WATCH_FN).toContain("root.isConnected");
  });

  it("caps the drop at a reply-length duration", () => {
    expect(WATCH_FN).toContain("dropDurationForReply(text)");
  });

  it("derives the cap from reply length with a sane floor and ceiling", () => {
    expect(dropDurationForReply("Noted.")).toBe(6000);
    expect(dropDurationForReply("")).toBe(6000);
    const short = dropDurationForReply("One two three four five.");
    const long = dropDurationForReply(
      "One two three four five six seven eight nine ten eleven twelve.",
    );
    expect(long).toBeGreaterThan(short);
    expect(dropDurationForReply("word ".repeat(200))).toBe(30000);
    // A 40-word quip (the prompt ceiling) fits comfortably under the cap.
    expect(dropDurationForReply("word ".repeat(40))).toBeLessThan(30000);
  });

  it("has no fixed 4.5s removal left", () => {
    expect(INTERVIEW_SRC).not.toContain("4500");
    expect(CSS_SRC).not.toContain("brass-drop 4.5s");
    // The drop-in ends visible; a separate fade takes it down.
    expect(CSS_SRC).toContain("brass-leave");
  });
});

describe("drop timing leaves the rest of the path alone", () => {
  it("keeps the speech handle as the single voice (outcome now reported)", () => {
    expect(CONTROL_SRC).toContain("Promise<SpeakResult>");
    expect(SPEAK_FN).toContain("tts.speak(text)");
  });

  it("keeps the wait-for-quiet behavior untouched", () => {
    expect(SPEAK_FN).toContain("i < 150");
    expect(SPEAK_FN).toContain("setTimeout(r, 200)");
    expect(SPEAK_FN).toContain("if (isSpeaking()) return;");
  });

  it("keeps reply turns out of the thread", () => {
    expect(INTERVIEW_SRC).toContain('t.role !== "reply"');
  });
});
