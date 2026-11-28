import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DECK, drawCards } from "./deck";
import {
  cardsFromState,
  getTarotState,
  saveTarotState,
  type TarotSpreadState,
} from "./tarot-state";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const INTERVIEW_VIEW = src("interview-view.ts");
const TAROT_VIEW = src("tarot-view.ts");

/** Slice one block out of a source file for ordering checks. */
function block(
  source: string,
  startMarker: string,
  endMarker: string,
): string {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  return source.slice(start, end);
}

const TAROT_STEP = block(
  INTERVIEW_VIEW,
  '} else if (step.kind === "tarot") {',
  "    } else {",
);

// Bare-node localStorage stub, same shape as tarot-persist.test.ts.
let store: Map<string, string>;
let realStorage: unknown;
beforeEach(() => {
  store = new Map<string, string>();
  realStorage = (globalThis as Record<string, unknown>).localStorage;
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    configurable: true,
  });
});
afterEach(() => {
  Object.defineProperty(globalThis, "localStorage", {
    value: realStorage,
    configurable: true,
  });
});

describe("interview reuses today's stored spread", () => {
  it("reads the same store the Tarot tab restores from", () => {
    expect(TAROT_STEP).toContain("getTarotState(todayISO())");
    expect(TAROT_STEP).toContain("cardsFromState(stored)");
    expect(TAROT_STEP).toContain("restored ?? drawCards(");
  });

  it("keeps the stored deck instead of the Settings preference", () => {
    expect(TAROT_STEP).toContain(
      "stored && restored ? stored.deck : getDeck()",
    );
    // Restoring a deck never writes the preference.
    expect(INTERVIEW_VIEW).not.toContain("setDeck");
  });

  it("a fresh interview deal is the Tarot tab's seeded daily draw", () => {
    const seed = "drawCards(`${getDeviceId()}:${todayISO()}`, 3)";
    expect(TAROT_STEP).toContain(seed);
    // Byte-identical seed on both sides: whoever deals first, the
    // cards match what the other side would have dealt.
    expect(TAROT_VIEW).toContain(seed);
  });

  it("the seeded deal is stable, so both sides agree all day", () => {
    const a = drawCards("device-1:2026-11-24", 3);
    const b = drawCards("device-1:2026-11-24", 3);
    expect(a.map((c) => `${c.id}:${c.reversed}`)).toEqual(
      b.map((c) => `${c.id}:${c.reversed}`),
    );
  });
});

describe("interview deal and reveals persist for the Tarot tab", () => {
  it("a fresh deal persists immediately with no reveals and no reading", () => {
    const deal = block(
      TAROT_STEP,
      "if (!stored || !restored) {",
      "const revealed = new Set<number>();",
    );
    expect(deal).toContain("saveTarotState({");
    expect(deal).toContain("date: todayISO(),");
    expect(deal).toContain("revealed: [],");
    expect(deal).toContain("reading: null,");
  });

  it("an existing stored spread is never overwritten by the deal", () => {
    // The save sits inside the no-stored-spread branch only.
    expect(TAROT_STEP.indexOf("if (!stored || !restored) {")).toBeGreaterThan(
      -1,
    );
    const before = TAROT_STEP.slice(
      0,
      TAROT_STEP.indexOf("if (!stored || !restored) {"),
    );
    expect(before).not.toContain("saveTarotState");
  });

  it("each interview reveal merges back into the stored spread", () => {
    const addAt = TAROT_STEP.indexOf("revealed.add(i);");
    const persistAt = TAROT_STEP.indexOf("persistInterviewReveal(i);");
    expect(addAt).toBeGreaterThan(-1);
    // Merge runs on the reveal path, right after the local add —
    // and re-taps return early, so they never re-fire it.
    expect(persistAt).toBeGreaterThan(addAt);
    expect(persistAt - addAt).toBeLessThan(120);
  });

  it("the merge unions reveals and preserves the stored reading", () => {
    const merge = block(
      TAROT_STEP,
      "function persistInterviewReveal(index: number): void {",
      "drawn.forEach((card, i) => {",
    );
    expect(merge).toContain("...cur,");
    expect(merge).toContain("[...new Set([...cur.revealed, index])].sort()");
    // A newer deal shuffled elsewhere wins and is left alone.
    expect(merge).toContain("if (!sameDeal) return;");
  });
});

describe("interview flip starts the reading early", () => {
  it("shares the warm-up's pre-generation starter", () => {
    expect(INTERVIEW_VIEW).toContain("startTarotPregeneration");
    expect(INTERVIEW_VIEW).toContain('from "./entry-warmup"');
  });

  it("the first flip kicks off text and voice for the dealt cards", () => {
    const addAt = TAROT_STEP.indexOf("revealed.add(i);");
    const kickAt = TAROT_STEP.indexOf("startTarotPregeneration(drawn)");
    expect(addAt).toBeGreaterThan(-1);
    // On the reveal path, after the local add — re-taps return early
    // above, so they never re-fire it.
    expect(kickAt).toBeGreaterThan(addAt);
  });

  it("later flips never re-fire it", () => {
    const kickAt = TAROT_STEP.indexOf("startTarotPregeneration(drawn)");
    const guard = TAROT_STEP.lastIndexOf("if (!pregenStarted)", kickAt);
    expect(guard).toBeGreaterThan(-1);
    expect(TAROT_STEP).toContain("pregenStarted = true;");
  });
});

describe("carry-through across the shared store", () => {
  function interviewDeal(): TarotSpreadState {
    const cards = drawCards("device-1:2026-11-24", 3);
    return {
      date: "2026-11-24",
      deck: "brassworks",
      cards: cards.map((c) => ({ id: c.id, reversed: c.reversed })),
      revealed: [0, 1, 2],
      reading: null,
    };
  }

  it("interview cards restore on the Tarot tab the same day", () => {
    // The interview's deal lands in the store; the Tarot tab reads
    // the same key and resolves the same full cards.
    saveTarotState(interviewDeal());
    const stored = getTarotState("2026-11-24")!;
    expect(stored).not.toBeNull();
    const cards = cardsFromState(stored)!;
    expect(cards.map((c) => `${c.id}:${c.reversed}`)).toEqual(
      interviewDeal().cards.map((c) => `${c.id}:${c.reversed}`),
    );
    expect(cards[0].name).toBe(
      DECK.find((d) => d.id === cards[0].id)!.name,
    );
  });

  it("nothing carries through on a different day", () => {
    saveTarotState(interviewDeal());
    expect(getTarotState("2026-11-25")).toBeNull();
  });

  it("a Tarot-tab reading survives later interview reveals", () => {
    // Tarot tab dealt, revealed, and generated first; the interview
    // reuses the cards and its reveal merge keeps the reading.
    const dealt = interviewDeal();
    saveTarotState({
      ...dealt,
      revealed: [0, 1, 2],
      reading: { text: "The full reading.", model: "m1" },
    });
    const cur = getTarotState("2026-11-24")!;
    saveTarotState({
      ...cur,
      revealed: [...new Set([...cur.revealed, 0])].sort(),
    });
    expect(getTarotState("2026-11-24")?.reading).toEqual({
      text: "The full reading.",
      model: "m1",
    });
  });
});
