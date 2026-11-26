import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  paintSpokenWord,
  renderSpokenWords,
  spokenWordsHtml,
  tokenizeSpoken,
  wordIndexAtTime,
  wordWeights,
  type WordSpan,
} from "./speech-highlight";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const HL_SRC = src("speech-highlight.ts");
const TTS_SRC = src("tts.ts");
const TODAY_SRC = src("today-view.ts");
const OUIJA_VIEW = src("ouija-view.ts");
const STYLE = src("style.css");

function fakeSpan(): WordSpan & {
  classes: Set<string>;
  scrolled: object | undefined;
} {
  const classes = new Set<string>();
  const span: WordSpan & { classes: Set<string>; scrolled: object | undefined } = {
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

describe("tokenizeSpoken", () => {
  it("splits words and keeps every gap", () => {
    expect(tokenizeSpoken("Step  right\nup!")).toEqual([
      { text: "Step", isWord: true },
      { text: "  ", isWord: false },
      { text: "right", isWord: true },
      { text: "\n", isWord: false },
      { text: "up!", isWord: true },
    ]);
  });

  it("yields no tokens for empty text", () => {
    expect(tokenizeSpoken("")).toEqual([]);
  });
});

describe("spokenWordsHtml", () => {
  it("wraps words and passes whitespace through", () => {
    expect(spokenWordsHtml("Step right\nup")).toBe(
      `<span class="w">Step</span> <span class="w">right</span>\n<span class="w">up</span>`,
    );
  });

  it("escapes generated prose", () => {
    expect(spokenWordsHtml("Mars & <Venus>")).toBe(
      `<span class="w">Mars</span> <span class="w">&amp;</span> <span class="w">&lt;Venus&gt;</span>`,
    );
  });

  it("renders nothing for empty text", () => {
    expect(spokenWordsHtml("")).toBe("");
  });
});

describe("renderSpokenWords", () => {
  it("fills the plate and returns the words in order", () => {
    const plate = { innerHTML: "stale" };
    expect(renderSpokenWords(plate, "Step right up")).toEqual([
      "Step",
      "right",
      "up",
    ]);
    expect(plate.innerHTML).toBe(spokenWordsHtml("Step right up"));
  });
});

describe("wordWeights", () => {
  it("weighs words by length plus the gap after", () => {
    expect(wordWeights(["a", "much", "longerword"])).toEqual([2, 5, 11]);
  });
});

describe("wordIndexAtTime", () => {
  it("reports -1 when there is nothing to highlight", () => {
    expect(wordIndexAtTime([], 1, 10)).toBe(-1);
    expect(wordIndexAtTime([2, 2], 1, 0)).toBe(-1);
    expect(wordIndexAtTime([2, 2], 1, NaN)).toBe(-1);
    expect(wordIndexAtTime([2, 2], NaN, 10)).toBe(-1);
    expect(wordIndexAtTime([2, 2], -1, 10)).toBe(-1);
    expect(wordIndexAtTime([0, 0], 1, 10)).toBe(-1);
  });

  it("opens on the first word and closes on the last", () => {
    expect(wordIndexAtTime([2, 2, 2], 0, 10)).toBe(0);
    expect(wordIndexAtTime([2, 2, 2], 10, 10)).toBe(2);
    expect(wordIndexAtTime([2, 2, 2], 99, 10)).toBe(2);
  });

  it("lets long words hold the spotlight longer", () => {
    // Mid-playback with a heavy first word: still on word 0.
    expect(wordIndexAtTime([9, 1], 5, 10)).toBe(0);
    // Same moment with a heavy last word: already on word 1.
    expect(wordIndexAtTime([1, 9], 5, 10)).toBe(1);
  });

  it("sweeps every word exactly once, in order", () => {
    const weights = wordWeights(["a", "much", "longerword"]);
    const seen = new Set<number>();
    let last = -1;
    for (let t = 0; t <= 10.001; t += 0.05) {
      const i = wordIndexAtTime(weights, t, 10);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(3);
      expect(i).toBeGreaterThanOrEqual(last);
      last = i;
      seen.add(i);
    }
    expect(seen).toEqual(new Set([0, 1, 2]));
  });
});

describe("paintSpokenWord", () => {
  it("moves the glow and eases the lit word into view", () => {
    const spans = [fakeSpan(), fakeSpan(), fakeSpan()];
    paintSpokenWord(spans, 1);
    expect(spans[0].classes.has("saying")).toBe(false);
    expect(spans[1].classes.has("saying")).toBe(true);
    expect(spans[2].classes.has("saying")).toBe(false);
    expect(spans[1].scrolled).toEqual({ block: "nearest" });
    expect(spans[0].scrolled).toBeUndefined();
  });

  it("clears the glow on -1 and survives spans without scroll", () => {
    const bare: WordSpan = {
      classList: { add: () => {}, remove: () => {} },
    };
    const lit = fakeSpan();
    lit.classes.add("saying");
    expect(() => paintSpokenWord([lit, bare], -1)).not.toThrow();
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
    expect(TODAY_SRC).toContain("renderSpokenWords");
    // Spoken words must BE the plated words, or the glow lies.
    expect(TODAY_SRC).toContain("tts.speak(clean)");
  });

  it("lights the Brassmaster oracle answer as he speaks it", () => {
    expect(OUIJA_VIEW).toContain("mountSpeechHighlight");
    expect(OUIJA_VIEW).toContain("tokenizeSpoken");
    expect(OUIJA_VIEW).toContain('span.className = "w"');
  });

  it("styles the lit word on both speaking plates", () => {
    expect(STYLE).toContain(".reading .w.saying");
    expect(STYLE).toContain(".brassmaster-speech .w.saying");
  });
});
