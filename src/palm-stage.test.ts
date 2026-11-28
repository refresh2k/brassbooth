import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

function asset(name: string): Buffer {
  return readFileSync(
    fileURLToPath(new URL(`../public/assets/${name}`, import.meta.url)),
  );
}

const PALM_VIEW = src("palm-view.ts");
const STYLE = src("style.css");

const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

describe("palm brassmaster assets", () => {
  it("ships the card page image as a real JPEG", () => {
    const card = asset("palm-brassmaster-card.jpg");
    expect(card.length).toBeGreaterThan(10000);
    expect(card.subarray(0, 3).equals(JPEG_MAGIC)).toBe(true);
  });

  it("ships the animated frame as a real GIF", () => {
    const live = asset("palm.gif");
    expect(live.length).toBeGreaterThan(1000);
    expect(live.subarray(0, 6).toString("ascii")).toBe("GIF89a");
  });
});

describe("palm brassmaster stage", () => {
  it("shows the card as the page image with the animated frame parked", () => {
    expect(PALM_VIEW).toContain('id="palm-stage"');
    expect(PALM_VIEW).toContain('src="/assets/palm-brassmaster-card.jpg"');
    expect(PALM_VIEW).toContain('src="/assets/palm.gif"');
    expect(PALM_VIEW).toContain("brassmaster-still");
    expect(PALM_VIEW).toContain("brassmaster-live hidden");
  });

  it("puts the controls on the left and the Brassmaster on the right", () => {
    // One top plate: the pick/read controls come first in source
    // order (left), the stage second (right).
    expect(PALM_VIEW).toContain("palm-layout");
    expect(PALM_VIEW).toContain("palm-controls");
    expect(PALM_VIEW.indexOf('id="palm-pick"')).toBeLessThan(
      PALM_VIEW.indexOf('id="palm-stage"'),
    );
    expect(PALM_VIEW.indexOf('id="btn-read"')).toBeLessThan(
      PALM_VIEW.indexOf('id="palm-stage"'),
    );
  });

  it("never shows the picked photo on the page", () => {
    expect(PALM_VIEW).not.toContain("palm-preview");
    expect(PALM_VIEW).not.toContain("palmPreview");
  });

  it("falls back to the placeholder treatment, never a broken icon", () => {
    expect(PALM_VIEW).toContain("brass-placeholder hidden");
    expect(PALM_VIEW).toContain("maybePlaceholder");
    expect(PALM_VIEW).toContain('addEventListener("error"');
  });

  it("is styled aspect-true for the card art with a parked-frame override", () => {
    expect(STYLE).toContain(".palm-stage");
    const img = STYLE.slice(STYLE.indexOf(".palm-stage img {"));
    expect(img.slice(0, 300)).toContain(
      "width: min(100%, 320px, calc(52vh * 640 / 954))",
    );
    // `.palm-stage img` (0,1,1) outranks plain `.hidden` (0,1,0):
    // without this override both frames show side by side.
    const parked = STYLE.slice(STYLE.indexOf(".palm-stage img.hidden {"));
    expect(parked.slice(0, 100)).toContain("display: none");
  });

  it("lays the controls left and the stage right in one row", () => {
    expect(STYLE).toContain(".palm-layout");
    const layout = STYLE.slice(STYLE.indexOf(".palm-layout {"));
    expect(layout.slice(0, 200)).toContain("display: flex");
    expect(STYLE).toContain(".palm-controls");
  });
});

describe("palm spoken fortune", () => {
  it("mounts the shared tts-control over the fortune", () => {
    expect(PALM_VIEW).toContain("mountTtsControl");
    expect(PALM_VIEW).toContain('id="palm-tts-slot"');
    expect(PALM_VIEW).toContain("getText: () => lastAnswer");
  });

  it("speaks the fortune fire-and-forget; showing never waits on speech", () => {
    expect(PALM_VIEW).toContain("renderSpokenSentences(text, answer)");
    expect(PALM_VIEW).toContain("tts");
    expect(PALM_VIEW).toContain(".speak(answer)");
    // Once playback actually starts the animated frame swaps in.
    expect(PALM_VIEW).toContain('speakResult === "spoken"');
    expect(PALM_VIEW).toContain("showAnimated()");
  });

  it("glows the spoken sentence and tracks live speech on the stage", () => {
    expect(PALM_VIEW).toContain("mountSpeechHighlight");
    expect(PALM_VIEW).toContain("sentenceWeights(sentences)");
    expect(PALM_VIEW).toContain("isSpeaking()");
    expect(PALM_VIEW).toContain("showStageStill");
    expect(PALM_VIEW).toContain("showStageAnimated");
  });

  it("a new reading silences the last one and re-parks the card", () => {
    const click = PALM_VIEW.slice(PALM_VIEW.indexOf("btnRead.addEventListener"));
    expect(click).toContain("tts.stop()");
    expect(click).toContain("showStill()");
  });

  it("keeps the photo private and the fortune on-device", () => {
    expect(PALM_VIEW).toContain("askNanoStrictParts");
    expect(PALM_VIEW).toContain("badge badge--on-device sm");
    expect(PALM_VIEW).toContain("voiceFor(");
  });
});
