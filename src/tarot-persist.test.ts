import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DECK, drawCards } from "./deck";
import { getDeck, setDeck } from "./decks";
import {
  cardsFromState,
  getTarotState,
  saveTarotState,
  todayISO,
  type TarotSpreadState,
} from "./tarot-state";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const TAROT_VIEW = src("tarot-view.ts");
const INTERVIEW_VIEW = src("interview-view.ts");
const READINGS = src("readings.ts");
const DIARY_VIEW = src("diary-view.ts");

function spread(over: Partial<TarotSpreadState> = {}): TarotSpreadState {
  return {
    date: "2026-11-24",
    deck: "brassworks",
    cards: [
      { id: DECK[0].id, reversed: true },
      { id: DECK[10].id, reversed: false },
      { id: DECK[20].id, reversed: true },
    ],
    revealed: [0, 2],
    reading: { text: "Three short paragraphs plus a synthesis.", model: "m1" },
    ...over,
  };
}

// Bare-node localStorage stub, same shape as runes.test.ts.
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

describe("tarot daily-spread store", () => {
  it("round-trips revealed positions, reading, deck, and cards", () => {
    expect(getTarotState("2026-11-24")).toBeNull();
    saveTarotState(spread());
    expect(getTarotState("2026-11-24")).toEqual(spread());
  });

  it("never restores another date's state", () => {
    saveTarotState(spread({ date: "2026-11-23" }));
    expect(getTarotState("2026-11-24")).toBeNull();
    // …but today's own state still restores.
    expect(getTarotState("2026-11-23")).toEqual(
      spread({ date: "2026-11-23" }),
    );
  });

  it("rejects corrupt or misshapen payloads", () => {
    saveTarotState(spread());
    expect(getTarotState("2026-11-24")).not.toBeNull();
    store.set("brass-booth-tarot-draw", "{nope");
    expect(getTarotState("2026-11-24")).toBeNull();

    const bad: Partial<TarotSpreadState>[] = [
      { cards: [{ id: DECK[0].id, reversed: false }] },
      {
        cards: [
          { id: "bogus-card", reversed: false },
          { id: DECK[1].id, reversed: false },
          { id: DECK[2].id, reversed: false },
        ],
      },
      { revealed: [0, 3] },
      { revealed: [1, 1] },
      { deck: "bogus" as TarotSpreadState["deck"] },
      { reading: { text: "", model: "m" } },
    ];
    for (const over of bad) {
      saveTarotState({ ...spread(), ...over });
      expect(getTarotState("2026-11-24"), JSON.stringify(over)).toBeNull();
    }
  });

  it("a redraw replaces the stored state", () => {
    saveTarotState(spread({ revealed: [0, 1, 2] }));
    const fresh = spread({
      cards: [
        { id: DECK[5].id, reversed: false },
        { id: DECK[6].id, reversed: false },
        { id: DECK[7].id, reversed: false },
      ],
      revealed: [],
      reading: null,
    });
    saveTarotState(fresh);
    expect(getTarotState("2026-11-24")).toEqual(fresh);
  });

  it("a reveal updates the stored state", () => {
    saveTarotState(spread({ revealed: [0], reading: null }));
    saveTarotState(spread({ revealed: [0, 1], reading: null }));
    expect(getTarotState("2026-11-24")?.revealed).toEqual([0, 1]);
  });
});

describe("tarot restore: reversed flags", () => {
  it("the seeded daily draw yields identical cards and flags per seed", () => {
    const a = drawCards("device-1:2026-11-24", 3);
    const b = drawCards("device-1:2026-11-24", 3);
    expect(a.map((c) => `${c.id}:${c.reversed}`)).toEqual(
      b.map((c) => `${c.id}:${c.reversed}`),
    );
  });

  it("cardsFromState restores every reversed flag exactly", () => {
    const cards = cardsFromState(spread());
    expect(cards?.map((c) => c.reversed)).toEqual([true, false, true]);
    expect(cards?.map((c) => c.id)).toEqual([
      DECK[0].id,
      DECK[10].id,
      DECK[20].id,
    ]);
    // Full names and art resolve — the spread renders, not just ids.
    expect(cards?.[0].name).toBe(DECK[0].name);
    expect(cards?.[0].file).toBe(DECK[0].file);
  });

  it("a store round-trip keeps the flags", () => {
    saveTarotState(spread());
    const loaded = getTarotState("2026-11-24")!;
    expect(cardsFromState(loaded)?.map((c) => c.reversed)).toEqual([
      true,
      false,
      true,
    ]);
  });

  it("cardsFromState misses cleanly on an unknown id", () => {
    const state = spread();
    state.cards[1] = { id: "bogus-card", reversed: false };
    expect(cardsFromState(state)).toBeNull();
  });
});

describe("tarot day boundary", () => {
  it("uses the local-calendar date the seeded draw is keyed by", () => {
    const d = new Date();
    const expected =
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    expect(todayISO()).toBe(expected);
    // The draw seed and the store lookup share this boundary.
    expect(TAROT_VIEW).toContain("drawCards(`${getDeviceId()}:${todayISO()}`");
    expect(TAROT_VIEW).toContain("getTarotState(todayISO())");
  });
});

describe("tarot view restore wiring", () => {
  it("mounts from stored state: same cards, positions, reading, deck", () => {
    expect(TAROT_VIEW).toContain("cardsFromState(stored)");
    expect(TAROT_VIEW).toContain(
      "const revealed = new Set<number>(\n    stored && restoredCards ? stored.revealed : [],\n  );",
    );
    expect(TAROT_VIEW).toContain("storedReading");
    // The restored mount re-deals the UI (buttons, spread, reading
    // panel) instead of asking for a draw.
    expect(TAROT_VIEW).toContain("if (restoring) {");
    const restoring = TAROT_VIEW.slice(TAROT_VIEW.indexOf("if (restoring) {"));
    expect(restoring).toContain("renderSpread()");
    expect(restoring).toContain("tarotText.textContent = storedReading.text");
    expect(restoring).toContain("readingPanel.classList.remove");
  });

  it("a stored reading restores with no AI call", () => {
    // The stored-reading branch renders text only; the auto-retry
    // for a null reading lives in the else branch (covered in
    // tarot-restore-reading.test.ts).
    const branch = TAROT_VIEW.slice(TAROT_VIEW.indexOf("if (storedReading) {"));
    const block = branch.slice(0, branch.indexOf("} else if (revealed.size"));
    expect(block).toContain("tarotText.textContent = storedReading.text");
    expect(block).toContain("readingPanel.classList.remove");
    expect(block).not.toContain("interpret(");
    expect(block).not.toContain("cloudGenerate");
    expect(block).not.toContain("askNano");
  });

  it("deal, reveal, and reading all persist", () => {
    const deal = TAROT_VIEW.slice(TAROT_VIEW.indexOf("function deal("));
    expect(deal.slice(0, deal.indexOf("btnDraw.addEventListener"))).toContain(
      "persistSpread()",
    );
    const reveal = TAROT_VIEW.slice(TAROT_VIEW.indexOf("revealed.add(i);"));
    expect(reveal.slice(0, 120)).toContain("persistSpread()");
    const interp = TAROT_VIEW.slice(TAROT_VIEW.indexOf("async function interpret("));
    expect(
      interp.slice(0, interp.indexOf("if (restoring) {")),
    ).toContain("persistSpread()");
  });

  it("redraw flows through deal, replacing stored state", () => {
    const redraw = TAROT_VIEW.slice(TAROT_VIEW.indexOf("btnRedraw.addEventListener"));
    const block = redraw.slice(0, redraw.indexOf("async function interpret("));
    expect(block).toContain("deal(drawRandom(3))");
    expect(block).not.toContain("saveTarotState");
  });
});

describe("interview shares the daily spread", () => {
  it("reuses today's stored cards instead of dealing its own", () => {
    expect(INTERVIEW_VIEW).toContain("tarot-state");
    expect(INTERVIEW_VIEW).toContain("getTarotState(todayISO())");
    expect(INTERVIEW_VIEW).toContain("cardsFromState(stored)");
    expect(INTERVIEW_VIEW).toContain("saveTarotState");
    // No more private unseeded deal: a fresh interview deal is the
    // same seeded daily draw the Tarot tab deals.
    expect(INTERVIEW_VIEW).not.toContain("drawRandom(3)");
    expect(INTERVIEW_VIEW).toContain(
      "drawCards(`${getDeviceId()}:${todayISO()}`, 3)",
    );
  });
});

describe("persisted-deck rule", () => {
  it("a restored spread renders in the deck it was drawn with", () => {
    expect(TAROT_VIEW).toContain(
      "stored && restoredCards ? stored.deck : getDeck()",
    );
  });

  it("restoring never overwrites the Settings deck preference", () => {
    // The Tarot page holds no picker and writes no deck: the
    // preference stays whatever Settings chose.
    expect(TAROT_VIEW).not.toContain("setDeck");
  });

  it("every fresh deal reads the Settings deck fresh", () => {
    const deal = TAROT_VIEW.slice(TAROT_VIEW.indexOf("function deal("));
    const block = deal.slice(0, deal.indexOf("btnDraw.addEventListener"));
    expect(block).toContain("deck = getDeck()");
    expect(block).toContain("root.dataset.deck = deck");
  });

  it("stored deck and preference stay independent in the stores", () => {
    // Drawn in Rider-Waite, then the Settings deck switches: the
    // stored spread still reports its drawn deck while fresh draws
    // would use the new preference.
    setDeck("rider-waite");
    saveTarotState(spread({ date: "2026-11-24", deck: "rider-waite" }));
    setDeck("brassworks");
    expect(getTarotState("2026-11-24")?.deck).toBe("rider-waite");
    expect(getDeck()).toBe("brassworks");
  });
});

describe("past draws box removed from Tarot", () => {
  it("carries no history panel or history wiring", () => {
    expect(TAROT_VIEW).not.toContain("tarot-history");
    expect(TAROT_VIEW).not.toContain("Past draws");
    expect(TAROT_VIEW).not.toContain("history-list");
    expect(TAROT_VIEW).not.toContain("renderHistory");
    expect(TAROT_VIEW).not.toContain("listReadings");
  });

  it("still saves each new reading for the Diary", () => {
    expect(TAROT_VIEW).toContain("saveReading({");
    expect(TAROT_VIEW).toContain("cards: tarotCardsMeta(cards)");
  });

  it("stored readings and the Diary are untouched", () => {
    expect(READINGS).toContain("export async function saveReading(");
    expect(READINGS).toContain("export async function listReadings(");
    expect(DIARY_VIEW).toContain('id="diary-list"');
  });
});
