import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CRYSTALS } from "./data/crystals-herbs";
import { getDayDraw, saveDayDraw } from "./data/runes";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const RUNES_VIEW = src("runes-view.ts");
const STYLE = src("style.css");
const DESKTOP = src("styles/desktop.css");
const SETTINGS_VIEW = src("settings-view.ts");

// Previous round's settled line — it explained a dead button, so it
// is gone along with the button.
const RESTING_COPY = "Today's rune is drawn — the pouch rests till tomorrow";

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

describe("runes result replaces pouch: the swap", () => {
  it("revealing a draw removes the pouch and renders the result in its place", () => {
    // One path performs the swap: pouch out, result in, in order.
    expect(RUNES_VIEW).toContain(
      "function revealDraw(draw: DayDraw): void {\n    pouch.remove();\n    renderDraw(result, draw);\n  }",
    );
    // The result renders only through the swap — no other call site.
    expect(RUNES_VIEW.match(/renderDraw\(result/g)?.length).toBe(1);
    // No disabled-pouch UI anywhere: no settle helper, no disabled
    // flag, no resting line, no hint rewrite.
    expect(RUNES_VIEW).not.toContain("settlePouch");
    expect(RUNES_VIEW).not.toContain("pouch.disabled");
    expect(RUNES_VIEW).not.toContain(RESTING_COPY);
    expect(RUNES_VIEW).not.toContain('(".pouch-hint")');
  });

  it("the result block carries rune, crystal, and reading", () => {
    expect(RUNES_VIEW).toContain("glyph.textContent = rune.glyph");
    expect(RUNES_VIEW).toContain("name.textContent = `${rune.name} · ${crystal.name}`");
    expect(RUNES_VIEW).toContain("meaning.textContent = rune.meaning");
    expect(RUNES_VIEW).toContain("use.textContent = `Carry ${crystal.name}: ${crystal.howTo}`");
    expect(RUNES_VIEW).toContain("rune-crystal-img");
    // The block's own caption stays as is.
    expect(RUNES_VIEW).toContain("Cast for today");
  });

  it("no disabled-pouch presentation remains in the stylesheets", () => {
    expect(STYLE).not.toContain(".rune-pouch:disabled");
    expect(STYLE).not.toContain(RESTING_COPY);
    expect(DESKTOP).not.toContain(".rune-pouch:disabled {");
    expect(DESKTOP).not.toContain(RESTING_COPY);
  });
});

describe("runes result replaces pouch: mount states", () => {
  it("a revisit with today's pick shows the result and no pouch, with no shake", () => {
    // Mount reads the store once and swaps inside that branch.
    expect(RUNES_VIEW).toContain("const existing = getDayDraw(todayISO());");
    expect(RUNES_VIEW).toContain(
      "if (existing) {\n    revealDraw(existing);\n  }",
    );
    // No draw on revisit, so no shake step on that path.
    const mount = RUNES_VIEW.slice(
      RUNES_VIEW.indexOf("const existing = "),
      RUNES_VIEW.indexOf('pouch.addEventListener("click"'),
    );
    expect(mount).not.toContain("shuffling");
  });

  it("no pick today renders the pouch and an empty result slot", () => {
    expect(RUNES_VIEW).toContain(
      '<button type="button" class="rune-pouch" id="pouch"',
    );
    expect(RUNES_VIEW).toContain(
      '<div id="rune-result" class="rune-result" aria-live="polite"></div>',
    );
  });

  it("a stored pick for today swaps; none (or another day's) leaves the pouch", () => {
    const today = "2026-11-24";
    // Nothing stored → mount's `existing` is null → pouch stays.
    expect(getDayDraw(today)).toBeNull();
    // A previous day's pick never swaps today …
    saveDayDraw({
      dateISO: "2026-11-23",
      runeId: "fehu",
      crystalId: CRYSTALS[0].id,
    });
    expect(getDayDraw(today)).toBeNull();
    // …but today's own pick does.
    saveDayDraw({
      dateISO: today,
      runeId: "algiz",
      crystalId: CRYSTALS[1].id,
    });
    expect(getDayDraw(today)?.runeId).toBe("algiz");
  });

  it("the picked rune still renders from storage, unchanged", () => {
    saveDayDraw({
      dateISO: "2026-11-24",
      runeId: "sowilo",
      crystalId: CRYSTALS[2].id,
    });
    const draw = getDayDraw("2026-11-24")!;
    expect(draw).toEqual({
      dateISO: "2026-11-24",
      runeId: "sowilo",
      crystalId: CRYSTALS[2].id,
    });
    // The reveal path renders the stored draw through the swap.
    expect(RUNES_VIEW).toContain("revealDraw(existing)");
  });
});

describe("runes draw sequence: shake first, then the swap", () => {
  it("the tap shakes first; the result lands only when the shake completes", () => {
    const handler = RUNES_VIEW.slice(
      RUNES_VIEW.indexOf('pouch.addEventListener("click"'),
    );
    // Shake step starts, then the swap is scheduled for its end.
    const shakeAt = handler.indexOf('pouch.classList.add("shuffling")');
    const timeoutAt = handler.indexOf("window.setTimeout(cast, 700);");
    expect(shakeAt).toBeGreaterThan(-1);
    expect(timeoutAt).toBeGreaterThan(shakeAt);
    // Nothing renders between starting the shake and the swap: the
    // result never appears before or during the shake.
    const between = handler.slice(shakeAt, timeoutAt);
    expect(between).not.toContain("renderDraw");
    expect(between).not.toContain("revealDraw");
    // The swap itself lives inside cast, which the timeout fires.
    const cast = handler.slice(handler.indexOf("const cast = "));
    const block = cast.slice(0, cast.indexOf("};"));
    expect(block).toContain("saveDayDraw(draw);");
    expect(block).toContain("revealDraw(draw);");
    expect(block.indexOf("saveDayDraw(draw);")).toBeLessThan(
      block.indexOf("revealDraw(draw);"),
    );
  });

  it("the shake step is the global 0.7s pouch animation, on both platforms", () => {
    // Global shake rule + keyframes: no media query gates them, so
    // desktop and mobile shake the same element the same way.
    expect(STYLE).toContain(".rune-pouch.shuffling .pouch-photo {");
    expect(STYLE).toContain("animation: pouch-shake 0.7s");
    expect(STYLE).toContain("@keyframes pouch-shake");
    // The swap timeout matches the animation length: the swap
    // fires exactly when the shake finishes.
    expect(RUNES_VIEW).toContain("window.setTimeout(cast, 700);");
    // Desktop adds hover behavior but never redefines the shake.
    expect(DESKTOP).not.toContain("pouch-shake");
    expect(DESKTOP).not.toContain("animation");
  });
});

describe("runes shake on desktop: hover stands down while shaking", () => {
  it("the desktop transition and hover lift leave the shaking photo alone", () => {
    // The transition is off while shaking, so no running
    // transition competes with the shake on the same property.
    expect(DESKTOP).toContain(
      ".rune-pouch.shuffling .pouch-photo {\n    transition: none;\n  }",
    );
    // The hover transform (always active at click time on desktop)
    // is neutralized while shaking, so the shake owns the
    // photo's transform outright — the same state as mobile.
    const calm = DESKTOP.slice(
      DESKTOP.indexOf(".rune-pouch.shuffling:not(:disabled):hover .pouch-photo"),
    );
    expect(calm.slice(0, 120)).toContain("transform: none;");
    // The resting hover lift itself is untouched.
    expect(DESKTOP).toContain("transform: rotate(-3deg) scale(1.03);");
  });

  it("prefers-reduced-motion keeps the app's existing handling", () => {
    // JS skips the shake step entirely (same as the tarot deal).
    expect(RUNES_VIEW).toContain(
      'window.matchMedia("(prefers-reduced-motion: reduce)")',
    );
    expect(RUNES_VIEW).toContain(
      "if (reducedMotion) {\n      cast();\n      return;\n    }",
    );
    // CSS backup: no shake animation under reduced motion.
    const reduced = [...STYLE.matchAll(
      /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g,
    )]
      .map((m) => m[1])
      .find((b) => b.includes(".rune-pouch.shuffling .pouch-photo"));
    expect(reduced).toContain("animation: none;");
  });
});

describe("runes one-a-day: rule untouched", () => {
  it("the tap handler refuses a new draw once today is stored", () => {
    const handler = RUNES_VIEW.slice(
      RUNES_VIEW.indexOf('pouch.addEventListener("click"'),
    );
    // Guard re-reads the store per tap and returns before any draw.
    expect(handler).toContain("const stored = getDayDraw(todayISO());");
    const guardAt = handler.indexOf("if (stored) {");
    expect(guardAt).toBeGreaterThan(-1);
    const guard = handler.slice(guardAt, handler.indexOf("busy = true"));
    expect(guard).toContain("revealDraw(stored);\n      return;");
    expect(guard).not.toContain("drawDay");
    expect(guard).not.toContain("saveDayDraw");
    expect(guardAt).toBeLessThan(handler.indexOf("drawDay(todayISO())"));
    expect(guardAt).toBeLessThan(handler.indexOf("saveDayDraw(draw)"));
  });

  it("a fresh cast saves first, and both motion paths flow through it", () => {
    const cast = RUNES_VIEW.slice(RUNES_VIEW.indexOf("const cast = "));
    const block = cast.slice(0, cast.indexOf("};"));
    expect(block).toContain("saveDayDraw(draw);");
    expect(block).toContain("revealDraw(draw);");
    expect(block.indexOf("saveDayDraw(draw);")).toBeLessThan(
      block.indexOf("revealDraw(draw);"),
    );
    // Both motion paths flow through cast — no second-draw hole.
    expect(RUNES_VIEW).toContain("cast();\n      return;");
    expect(RUNES_VIEW).toContain("window.setTimeout(cast, 700);");
  });
});

describe("runes drawn layout: the cast stands alone", () => {
  it("desktop no longer splits pouch and result side by side", () => {
    // Pouch and result never coexist, so the side-by-side grid is
    // gone: whichever is present stands alone, centered.
    expect(DESKTOP).not.toContain(".rune-panel:has(#rune-result:not(:empty))");
    expect(DESKTOP).toContain(".rune-panel {");
    expect(DESKTOP).toContain(".rune-panel .pouch-photo {");
    expect(DESKTOP).toContain(".rune-panel .rune-glyph {");
  });
});

describe("runes one-a-day: reset consistency", () => {
  it("settings reset does not touch the rune draw — and any clearing restores the pouch", () => {
    // Reset clears intake state only; diary, history, and the rune
    // draw are kept (per the reset copy on the page).
    const reset = SETTINGS_VIEW.slice(
      SETTINGS_VIEW.indexOf("clearBirthMoment()"),
    );
    expect(SETTINGS_VIEW).toContain("clearBirthMoment()");
    expect(SETTINGS_VIEW).toContain("clearBirthData()");
    expect(SETTINGS_VIEW).toContain("clearTurns()");
    expect(SETTINGS_VIEW).toContain("clearSummary()");
    expect(SETTINGS_VIEW).not.toContain("rune-draw");
    expect(SETTINGS_VIEW).not.toContain("DayDraw");
    expect(reset).not.toContain("localStorage");
    // The pouch-vs-result state is re-derived from storage on every
    // mount, so clearing the pick anywhere brings the pouch back.
    expect(RUNES_VIEW).toContain("const existing = getDayDraw(todayISO());");
  });
});
