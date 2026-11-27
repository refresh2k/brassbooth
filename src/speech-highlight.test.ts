import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  paintSpokenSentence,
  renderSpokenSentences,
  sentenceIndexAtTime,
  sentenceWeights,
  spokenSentencesHtml,
  tokenizeSpokenSentences,
  type SentenceSpan,
} from "./speech-highlight";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const HL_SRC = src("speech-highlight.ts");
const TTS_SRC = src("tts.ts");
const TODAY_SRC = src("today-view.ts");
const OUIJA_VIEW = src("ouija-view.ts");
const STYLE = src("style.css");

function fakeSpan(): SentenceSpan & {
  classes: Set<string>;
  scrolled: object | undefined;
} {
  const classes = new Set<string>();
  const span: SentenceSpan & { classes: Set<string>; scrolled: object | undefined } = {
    classes,
    scrolled: undefined,
    classList: {
      add: (c: string) => {
        classes.add(c);
      },
      remove: (c: string) => {
        classes.delete(c);
      },
    },
    scrollIntoView: (o?: ScrollIntoViewOptions) => {
      span.scrolled = o;
    },
  };
  return span;
}

describe("tokenizeSpokenSentences", () => {
  it("splits sentences and keeps every gap", () => {
    expect(tokenizeSpokenSentences("Step right up.  Now bow!\nEncore?")).toEqual([
      { text: "Step right up.", isSentence: true },
      { text: "  ", isSentence: false },
      { text: "Now bow!", isSentence: true },
      { text: "\n", isSentence: false },
      { text: "Encore?", isSentence: true },
    ]);
  });

  it("keeps a terminator-less tail as one sentence", () => {
    expect(tokenizeSpokenSentences("Step right up")).toEqual([
      { text: "Step right up", isSentence: true },
    ]);
  });

  it("does not split inside abbreviations or decimals", () => {
    expect(tokenizeSpokenSentences("Meet Mr. Smith at 3.14 sharp. He waits.")).toEqual([
      { text: "Meet Mr. Smith at 3.14 sharp.", isSentence: true },
      { text: " ", isSentence: false },
      { text: "He waits.", isSentence: true },
    ]);
  });

  it("yields no tokens for empty text", () => {
    expect(tokenizeSpokenSentences("")).toEqual([]);
  });
});

describe("spokenSentencesHtml", () => {
  it("wraps sentences and passes whitespace through", () => {
    expect(spokenSentencesHtml("Step right up. Now bow!")).toBe(
      `<span class="s">Step right up.</span> <span class="s">Now bow!</span>`,
    );
  });

  it("escapes generated prose", () => {
    expect(spokenSentencesHtml("Mars & <Venus> rule. Truly!")).toBe(
      `<span class="s">Mars &amp; &lt;Venus&gt; rule.</span> <span class="s">Truly!</span>`,
    );
  });

  it("renders nothing for empty text", () => {
    expect(spokenSentencesHtml("")).toBe("");
  });
});

describe("renderSpokenSentences", () => {
  it("fills the plate and returns the sentences in order", () => {
    const plate = { innerHTML: "stale" };
    expect(renderSpokenSentences(plate, "Step right up. Now bow!")).toEqual([
      "Step right up.",
      "Now bow!",
    ]);
    expect(plate.innerHTML).toBe(spokenSentencesHtml("Step right up. Now bow!"));
  });
});

describe("sentenceWeights", () => {
  it("weighs sentences by length plus the gap after", () => {
    expect(sentenceWeights(["Hi.", "A much longer sentence."])).toEqual([4, 24]);
  });
});

describe("sentenceIndexAtTime", () => {
  it("reports -1 when there is nothing to highlight", () => {
    expect(sentenceIndexAtTime([], 1, 10)).toBe(-1);
    expect(sentenceIndexAtTime([2, 2], 1, 0)).toBe(-1);
    expect(sentenceIndexAtTime([2, 2], 1, NaN)).toBe(-1);
    expect(sentenceIndexAtTime([2, 2], NaN, 10)).toBe(-1);
    expect(sentenceIndexAtTime([2, 2], -1, 10)).toBe(-1);
    expect(sentenceIndexAtTime([0, 0], 1, 10)).toBe(-1);
  });

  it("opens on the first sentence and closes on the last", () => {
    expect(sentenceIndexAtTime([2, 2, 2], 0, 10)).toBe(0);
    expect(sentenceIndexAtTime([2, 2, 2], 10, 10)).toBe(2);
    expect(sentenceIndexAtTime([2, 2, 2], 99, 10)).toBe(2);
  });

  it("lets long sentences hold the spotlight longer", () => {
    // Mid-playback with a heavy first sentence: still on sentence 0.
    expect(sentenceIndexAtTime([9, 1], 5, 10)).toBe(0);
    // Same moment with a heavy last sentence: already on sentence 1.
    expect(sentenceIndexAtTime([1, 9], 5, 10)).toBe(1);
  });

  it("sweeps every sentence exactly once, in order", () => {
    const weights = sentenceWeights(["Hi.", "A much longer sentence.", "Bye!"]);
    const seen = new Set<number>();
    let last = -1;
    for (let t = 0; t <= 10.001; t += 0.05) {
      const i = sentenceIndexAtTime(weights, t, 10);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(3);
      expect(i).toBeGreaterThanOrEqual(last);
      last = i;
      seen.add(i);
    }
    expect(seen).toEqual(new Set([0, 1, 2]));
  });
});

describe("paintSpokenSentence", () => {
  it("moves the glow and eases the lit sentence into view", () => {
    const spans = [fakeSpan(), fakeSpan(), fakeSpan()];
    paintSpokenSentence(spans, 1);
    expect(spans[0].classes.has("saying")).toBe(false);
    expect(spans[1].classes.has("saying")).toBe(true);
    expect(spans[2].classes.has("saying")).toBe(false);
    expect(spans[1].scrolled).toEqual({ block: "nearest" });
    expect(spans[0].scrolled).toBeUndefined();
  });

  it("clears the glow on -1 and survives spans without scroll", () => {
    const bare: SentenceSpan = {
      classList: { add: () => {}, remove: () => {} },
    };
    const lit = fakeSpan();
    lit.classes.add("saying");
    expect(() => paintSpokenSentence([lit, bare], -1)).not.toThrow();
    expect(lit.classes.has("saying")).toBe(false);
  });
});

describe("speech highlight wiring", () => {
  it("exposes the audio clock from the TTS module", () => {
    expect(TTS_SRC).toContain("export function speechProgress");
  });

  it("follows playback frames and retires on unmount", () => {
    expect(HL_SRC).toContain("requestAnimationFrame");
    expect(HL_SRC).toContain("isConnected");
  });

  it("lights the Today reading as the Brassmaster reads it", () => {
    expect(TODAY_SRC).toContain("mountSpeechHighlight");
    expect(TODAY_SRC).toContain("renderSpokenSentences");
    // Spoken words must BE the plated words, or the glow lies.
    expect(TODAY_SRC).toContain("tts.speak(clean)");
  });

  it("lights the Brassmaster oracle answer as he speaks it", () => {
    expect(OUIJA_VIEW).toContain("mountSpeechHighlight");
    expect(OUIJA_VIEW).toContain("tokenizeSpokenSentences");
    expect(OUIJA_VIEW).toContain('span.className = "s"');
  });

  it("styles the lit sentence on both speaking plates", () => {
    expect(STYLE).toContain(".reading .s.saying");
    expect(STYLE).toContain(".brassmaster-speech .s.saying");
  });
});
