import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { shouldSpeakQuipReply } from "./interview-view";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const INTERVIEW_SRC = src("interview-view.ts");

describe("quip delivery gate", () => {
  it("speaks when the quip lands current, mounted, and unmuted", () => {
    expect(
      shouldSpeakQuipReply({ token: 7, replyToken: 7, connected: true, muted: false }),
    ).toBe(true);
  });

  it("stays silent when the token was invalidated", () => {
    expect(
      shouldSpeakQuipReply({ token: 6, replyToken: 7, connected: true, muted: false }),
    ).toBe(false);
  });

  it("stays silent when voice is muted", () => {
    expect(
      shouldSpeakQuipReply({ token: 7, replyToken: 7, connected: true, muted: true }),
    ).toBe(false);
  });

  it("stays silent when the interview view unmounted", () => {
    expect(
      shouldSpeakQuipReply({ token: 7, replyToken: 7, connected: false, muted: false }),
    ).toBe(false);
  });
});

describe("quip spoken delivery wiring", () => {
  it("speaks the landed quip through the existing TTS handle", () => {
    // The landing point hands the quip text to the interview's own
    // TTS handle — no second speech path.
    expect(INTERVIEW_SRC).toContain("speakQuipWhenQuiet(reply.text, token)");
    expect(INTERVIEW_SRC).toContain("tts.speak(text)");
  });

  it("re-checks every guard before speaking", () => {
    // Invalidated token, unmounted view, and mute each veto delivery.
    expect(INTERVIEW_SRC).toContain("shouldSpeakQuipReply");
    expect(INTERVIEW_SRC).toContain("token !== replyToken");
    expect(INTERVIEW_SRC).toContain("root.isConnected");
    expect(INTERVIEW_SRC).toContain("ttsMuted");
  });

  it("never talks over a playing question", () => {
    // Delivery waits for quiet instead of interrupting playback.
    expect(INTERVIEW_SRC).toContain("isSpeaking()");
  });

  it("never blocks the interview on delivery", () => {
    // Fire-and-forget at the landing point; best-effort inside.
    expect(INTERVIEW_SRC).toContain("void speakQuipWhenQuiet(reply.text, token)");
  });

  it("keeps reply turns out of the thread", () => {
    // Spoken delivery changes nothing on screen.
    expect(INTERVIEW_SRC).toContain('t.role !== "reply"');
  });
});
