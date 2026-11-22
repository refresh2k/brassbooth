import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cardDisplayName, DECK, drawCards, drawRandom } from "./deck";
import {
  TAROT_MEANINGS,
  TAROT_MEANINGS_REVERSED,
  tarotMeaning,
} from "./data/tarot-meanings";
import { tarotCardsMeta } from "./readings";
import { buildTarotInput } from "./tarot-view";
import { NORMAL_VOICE } from "./voice";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const TAROT_SRC = src("tarot-view.ts");
const INTERVIEW_SRC = src("interview-view.ts");
const STYLE = src("style.css");

describe("reversed draws: seeded determinism", () => {
  it("yields identical cards and identical reversal states per seed", () => {
    const a = drawCards("device-1:2026-11-21", 3);
    const b = drawCards("device-1:2026-11-21", 3);
    expect(a.map((c) => c.id)).toEqual(b.map((c) => c.id));
    expect(a.map((c) => c.reversed)).toEqual(b.map((c) => c.reversed));
  });

  it("keeps the card sequence for a seed unchanged (flags ride along)", () => {
    // Selection still consumes the stream first; reversal rolls come after.
    const a = drawCards("some-seed", 3);
    const b = drawCards("some-seed", 3);
    expect(a.map((c) => `${c.id}:${c.reversed}`)).toEqual(
      b.map((c) => `${c.id}:${c.reversed}`),
    );
  });

  it("leaves DECK itself upright and returns fresh objects", () => {
    drawCards("x", 78);
    drawRandom(78);
    expect(DECK.every((c) => c.reversed === false)).toBe(true);
    const a = drawCards("fresh", 3);
    const b = drawCards("fresh", 3);
    expect(a[0]).not.toBe(b[0]);
    expect(a[0]).toEqual(b[0]);
  });

  it("re-rolls reversals on the shuffle path", () => {
    // 30 unseeded draws never settle on one frozen pattern.
    const patterns = new Set<string>();
    for (let i = 0; i < 30; i++) {
      patterns.add(drawRandom(3).map((c) => (c.reversed ? "R" : "U")).join(""));
    }
    expect(patterns.size).toBeGreaterThan(1);
  });
});

describe("reversed draws: rate", () => {
  it("lands between 30% and 70% reversed over 1000 unseeded draws", () => {
    let reversed = 0;
    let total = 0;
    for (let i = 0; i < 1000; i++) {
      for (const c of drawRandom(3)) {
        total++;
        if (c.reversed) reversed++;
      }
    }
    const share = reversed / total;
    expect(share).toBeGreaterThan(0.3);
    expect(share).toBeLessThan(0.7);
  });
});

describe("reversed one-liners", () => {
  it("covers all 78 card ids with non-empty lines", () => {
    expect(Object.keys(TAROT_MEANINGS_REVERSED)).toHaveLength(78);
    for (const card of DECK) {
      const line = TAROT_MEANINGS_REVERSED[card.id];
      expect(line, `missing ${card.id}`).toBeDefined();
      expect(line.trim().length, card.id).toBeGreaterThan(0);
    }
  });

  it("keys exactly the upright set", () => {
    expect(new Set(Object.keys(TAROT_MEANINGS_REVERSED))).toEqual(
      new Set(Object.keys(TAROT_MEANINGS)),
    );
  });

  it("keeps every reversed line short, single-line, and distinct", () => {
    for (const [id, line] of Object.entries(TAROT_MEANINGS_REVERSED)) {
      expect(line, id).not.toContain("\n");
      expect(line.length, id).toBeLessThanOrEqual(60);
      expect(line, id).not.toBe(TAROT_MEANINGS[id]);
    }
  });
});

describe("reversed rendering", () => {
  it("rotates reversed art 180 degrees in the spread and the overlay", () => {
    expect(STYLE).toContain(".card-front-img.reversed");
    expect(STYLE).toMatch(/\.card-front-img\.reversed\s*\{[^}]*rotate\(180deg\)/);
    expect(STYLE).toContain(".card-focus img.reversed");
    expect(STYLE).toMatch(
      /\.card-focus img\.reversed\s*\{[^}]*rotate\(180deg\)/,
    );
  });

  it("styles the Reversed tag", () => {
    expect(STYLE).toContain(".reversed-tag");
  });

  it.each([["tarot tab", TAROT_SRC], ["interview step", INTERVIEW_SRC]])(
    "%s marks reversed art and tags only reversed cards",
    (_label, source) => {
      // Spread front: the reversed class rides a conditional — upright
      // cards render exactly as before.
      expect(source).toContain(
        '"card-face card-front-img" + (card.reversed ? " reversed" : "")',
      );
      // Tag element exists for reversed cards only.
      expect(source).toContain('tag.className = "reversed-tag');
      expect(source).toContain('tag.textContent = "Reversed"');
      expect(source).toContain("if (card.reversed) slot.append(tag)");
      // Big-card / tap-to-enlarge overlay: upside-down art plus the tag.
      expect(source).toContain("if (card.reversed) img.classList.add");
      expect(source).toContain('"reversed"');
    },
  );
});

describe("reversed tap-to-read", () => {
  it("shows the reversed line for reversed cards, upright otherwise", () => {
    for (const card of DECK) {
      expect(tarotMeaning({ ...card, reversed: true })).toBe(
        TAROT_MEANINGS_REVERSED[card.id],
      );
      expect(tarotMeaning({ ...card, reversed: false })).toBe(
        TAROT_MEANINGS[card.id],
      );
    }
  });

  it("never shows the upright line for a reversed card", () => {
    for (const card of DECK) {
      expect(tarotMeaning({ ...card, reversed: true })).not.toBe(
        TAROT_MEANINGS[card.id],
      );
    }
  });

  it("wires both views through tarotMeaning at tap time", () => {
    expect(TAROT_SRC).toContain("meaning.textContent = tarotMeaning(card)");
    expect(INTERVIEW_SRC).toContain(
      "meaning.textContent = tarotMeaning(card)",
    );
  });
});

describe("reversed reading context", () => {
  it("labels reversed cards and only reversed cards", () => {
    const up = { ...DECK[0], reversed: false };
    const down = { ...DECK[0], reversed: true };
    expect(cardDisplayName(up)).toBe(DECK[0].name);
    expect(cardDisplayName(up)).not.toContain("(reversed)");
    expect(cardDisplayName(down)).toBe(`${DECK[0].name} (reversed)`);
  });

  it("carries the reversed flag into the tarot prompt, never as upright", () => {
    const cards = [
      { ...DECK[0], reversed: true },
      { ...DECK[1], reversed: false },
      { ...DECK[2], reversed: true },
    ];
    const input = buildTarotInput(null, cards, NORMAL_VOICE);
    expect(input).toContain(`${DECK[0].name} (reversed)`);
    expect(input).toContain(`${DECK[2].name} (reversed)`);
    expect(input).toContain(`- Present: ${DECK[1].name}\n`);
    expect(input).toContain("never as upright");
  });

  it("omits every marker when the spread is fully upright", () => {
    const cards = DECK.slice(0, 3).map((c) => ({ ...c, reversed: false }));
    const input = buildTarotInput(null, cards, NORMAL_VOICE);
    // No card line carries the marker (the standing instruction
    // paragraph still names it so the model knows the convention).
    for (const c of cards) {
      expect(input).not.toContain(`${c.name} (reversed)`);
    }
  });

  it("encodes the saved reading meta with flags on reversed cards only", () => {
    const cards = [
      { ...DECK[0], reversed: true },
      { ...DECK[1], reversed: false },
    ];
    expect(tarotCardsMeta(cards)).toBe(`${DECK[0].id}:reversed,${DECK[1].id}`);
    expect(tarotCardsMeta([])).toBe("");
  });

  it("routes the tarot save and the interview answer through the markers", () => {
    expect(TAROT_SRC).toContain("cards: tarotCardsMeta(cards)");
    expect(INTERVIEW_SRC).toContain(
      "drawn.map((c) => cardDisplayName(c)).join(",
    );
  });
});
