import { describe, expect, it } from "vitest";
import { DECK } from "../deck";
import { TAROT_MEANINGS, tarotMeaning } from "./tarot-meanings";

describe("tarot one-line meanings", () => {
  it("covers all 78 cards, keyed by card id", () => {
    expect(DECK).toHaveLength(78);
    expect(Object.keys(TAROT_MEANINGS)).toHaveLength(78);
    for (const card of DECK) {
      expect(TAROT_MEANINGS[card.id], `missing ${card.id}`).toBeDefined();
    }
  });

  it("keeps every line short and single-line", () => {
    for (const [id, line] of Object.entries(TAROT_MEANINGS)) {
      expect(line.trim().length, id).toBeGreaterThan(0);
      expect(line, id).not.toContain("\n");
      expect(line.length, id).toBeLessThanOrEqual(60);
    }
  });

  it("tarotMeaning falls back to the card name", () => {
    expect(tarotMeaning(DECK[0])).toBe(TAROT_MEANINGS[DECK[0].id]);
    expect(
      tarotMeaning({
        id: "nope",
        name: "Mystery",
        arcana: "major",
        file: "",
        reversed: false,
      }),
    ).toBe("Mystery");
  });
});
