import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DECK } from "./deck";
import {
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

const TAROT_VIEW = src("tarot-view.ts");

/** The exact repro state: today's spread, all cards up, reading null. */
function repro(over: Partial<TarotSpreadState> = {}): TarotSpreadState {
  return {
    date: "2026-11-24",
    deck: "brassworks",
    cards: [
      { id: DECK[0].id, reversed: false },
      { id: DECK[10].id, reversed: true },
      { id: DECK[20].id, reversed: false },
    ],
    revealed: [0, 1, 2],
    reading: null,
    ...over,
  };
}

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

describe("repro state round-trips through the store", () => {
  it("a fully revealed spread with reading null restores as-is", () => {
    saveTarotState(repro());
    expect(getTarotState("2026-11-24")).toEqual(repro());
  });

  it("a later success persists the reading into the same draw", () => {
    saveTarotState(repro());
    saveTarotState(
      repro({ reading: { text: "The retry came through.", model: "m2" } }),
    );
    expect(getTarotState("2026-11-24")?.reading).toEqual({
      text: "The retry came through.",
      model: "m2",
    });
    expect(getTarotState("2026-11-24")?.revealed).toEqual([0, 1, 2]);
  });
});

describe("restore with a null reading rejoins the fresh-draw flow", () => {
  it("a fully revealed spread with no reading auto-fires generation", () => {
    const restoring = TAROT_VIEW.slice(TAROT_VIEW.indexOf("if (restoring) {"));
    // The null-reading branch is gated on every card being up.
    expect(restoring).toContain(
      "} else if (revealed.size === cards.length && cards.length === 3) {",
    );
    // ...and fires the same interpret() a fresh draw uses.
    expect(restoring).toContain("void interpret();");
    expect(restoring).toContain("getPrefs()");
  });

  it("the retry fires once per mount", () => {
    const restoring = TAROT_VIEW.slice(TAROT_VIEW.indexOf("if (restoring) {"));
    expect(TAROT_VIEW).toContain("let restoreFired = false;");
    expect(restoring).toContain("} else if (!restoreFired) {");
    expect(restoring).toContain("restoreFired = true;");
    // interpret()'s own busy guard backs the flag up.
    const interp = TAROT_VIEW.slice(TAROT_VIEW.indexOf("async function interpret("));
    expect(interp.slice(0, 200)).toContain("if (busy || cards.length !== 3) return;");
    // Exactly two interpret() call sites: the last-reveal handler
    // (fresh and partially revealed spreads) and the restore retry.
    expect(TAROT_VIEW.match(/void interpret\(\);/g)).toHaveLength(2);
  });

  it("the retry uses the same prompt path as a fresh draw", () => {
    const interp = TAROT_VIEW.slice(TAROT_VIEW.indexOf("async function interpret("));
    const body = interp.slice(0, interp.indexOf("if (restoring) {"));
    expect(body).toContain("buildTarotInput(approved, cards, voiceFor(prefs.roast))");
    expect(body).toContain("cloudGenerate(input, {");
  });

  it("local-only restores still get the settings link, never a retry", () => {
    const restoring = TAROT_VIEW.slice(TAROT_VIEW.indexOf("if (restoring) {"));
    const prefs = restoring.slice(restoring.indexOf("void getPrefs()"));
    expect(prefs).toContain("if (prefs.localOnly) {");
    expect(prefs).toContain("Turn on readings in Settings");
    // The link branch and the retry branch are exclusive.
    expect(prefs.indexOf("Turn on readings in Settings")).toBeLessThan(
      prefs.indexOf("} else if (!restoreFired) {"),
    );
  });

  it("a partially revealed spread waits for its last reveal", () => {
    // The retry sits inside the fully-revealed gate, so a spread
    // with cards still down never auto-fires; the flip handler
    // fires interpret() when the last card turns, as on a fresh draw.
    const flip = TAROT_VIEW.slice(TAROT_VIEW.indexOf("revealed.add(i);"));
    const gate = flip.slice(0, flip.indexOf("});"));
    expect(gate).toContain("if (revealed.size === cards.length) {");
    expect(gate).toContain("void interpret();");
  });
});

describe("reading panel on the retry", () => {
  it("interpret renders the shared panel under the cards", () => {
    const interp = TAROT_VIEW.slice(TAROT_VIEW.indexOf("async function interpret("));
    const body = interp.slice(0, interp.indexOf("if (restoring) {"));
    expect(body).toContain('tarotText.textContent = "Reading the cards…";');
    expect(body).toContain("readingPanel.classList.remove");
    // The same #tarot-reading panel the stored-reading branch shows.
    expect(TAROT_VIEW).toContain('id="tarot-reading"');
  });

  it("success fills the panel and persists the reading", () => {
    const interp = TAROT_VIEW.slice(TAROT_VIEW.indexOf("async function interpret("));
    const body = interp.slice(0, interp.indexOf("if (restoring) {"));
    expect(body).toContain("tarotText.textContent = cleanGeneratedText(reading.text);");
    expect(body).toContain("storedReading = {");
    expect(body).toContain("text: cleanGeneratedText(reading.text),");
    expect(body).toContain('model: "cloud",');
    expect(body).toContain("persistSpread()");
  });

  it("failure shows the friendly error INSIDE the panel, panel stays", () => {
    const interp = TAROT_VIEW.slice(TAROT_VIEW.indexOf("async function interpret("));
    const body = interp.slice(0, interp.indexOf("if (restoring) {"));
    const failure = body.slice(body.indexOf("} catch (err) {"));
    expect(failure).toContain("tarotText.textContent = friendlyCloudError(err);");
    // Never hidden, never blanked, never bounced to the draw box.
    expect(body).not.toContain("readingPanel.classList.add");
    expect(failure).not.toContain('tarotText.textContent = "";');
  });
});
