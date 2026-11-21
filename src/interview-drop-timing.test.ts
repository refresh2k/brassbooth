import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dropDurationForReply } from "./interview-view";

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

  it("drops exactly once, in the speak path after every gate passes", () => {
    // One call site in the whole file (plus the definition).
    expect(INTERVIEW_SRC.match(/showBrassmaster\(/g)).toHaveLength(2);
    expect(SPEAK_FN).toContain("showBrassmaster()");
    const dropAt = SPEAK_FN.lastIndexOf("showBrassmaster()");
    const lastGateAt = SPEAK_FN.lastIndexOf("shouldSpeakQuipReply");
    const speakAt = SPEAK_FN.indexOf("tts.speak(text)");
    expect(lastGateAt).toBeGreaterThan(-1);
    expect(speakAt).toBeGreaterThan(-1);
    // Gates, then the drop, then the voice — in that order.
    expect(lastGateAt).toBeLessThan(dropAt);
    expect(dropAt).toBeLessThan(speakAt);
  });

  it("dismisses the float when speech never starts", () => {
    // Blocked, failed, or muted mid-flight: no silent Brassmaster.
    expect(SPEAK_FN).toContain('result !== "spoken"');
    expect(SPEAK_FN).toContain("dismissDrop(float)");
  });

  it("re-checks the drop guards after synthesis before watching", () => {
    expect(SPEAK_FN).toContain("token !== replyToken");
    expect(SPEAK_FN).toContain("root.isConnected");
    expect(SPEAK_FN).toContain("watchDropEnd(float, text, token)");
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
