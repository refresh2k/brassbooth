import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DECKS } from "./decks";
import {
  computeChart,
  norm360,
  type NatalChart,
  type PlanetId,
} from "./ephemeris";
import { RUNES, runeForDate } from "./data/runes";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const WHEEL_SRC = src("wheel.ts");
const CAL_VIEW = src("calendar-view.ts");
const TAROT_VIEW = src("tarot-view.ts");
const SETTINGS_VIEW = src("settings-view.ts");
const STYLE = src("style.css");

/** James's screenshot chart: Minot ND, 1982-06-15 12:00 UTC-5. */
function minotChart(): NatalChart {
  return computeChart({
    utc: new Date("1982-06-15T17:00:00Z"),
    latitude: 48.2325,
    longitude: -101.2963,
  });
}

// --- Minimal DOM stub: renderWheel needs createElementNS + a few
// element methods, nothing else. -------------------------------------

class StubEl {
  tagName: string;
  attrs = new Map<string, string>();
  children: StubEl[] = [];
  text = "";
  classes = new Set<string>();
  classList = {
    add: (...cs: string[]): void => {
      for (const c of cs) this.classes.add(c);
    },
    toggle: (_c: string, _f?: boolean): void => {},
  };

  constructor(tag: string) {
    this.tagName = tag;
  }

  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }

  set textContent(v: string | null) {
    this.text = v ?? "";
  }

  append(...kids: StubEl[]): void {
    this.children.push(...kids);
  }

  replaceChildren(...kids: StubEl[]): void {
    this.children = [...kids];
  }

  addEventListener(_t: string, _l: () => void): void {}
}

function stubGlobals(): void {
  const g = globalThis as Record<string, unknown>;
  g.document = {
    createElementNS: (_ns: string, tag: string) => new StubEl(tag),
  };
  g.window = { matchMedia: () => ({ matches: false }) };
}

interface AspectLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  opacity: number;
}

function aspectLines(root: StubEl): AspectLine[] {
  const out: AspectLine[] = [];
  const walk = (el: StubEl): void => {
    if (el.tagName === "line" && el.attrs.has("opacity")) {
      const num = (k: string): number => Number(el.attrs.get(k));
      out.push({
        x1: num("x1"),
        y1: num("y1"),
        x2: num("x2"),
        y2: num("y2"),
        opacity: num("opacity"),
      });
    }
    for (const c of el.children) walk(c);
  };
  walk(root);
  return out;
}

async function renderMinot(
  selected: PlanetId | null,
  house: number | null,
): Promise<{ chart: NatalChart; lines: AspectLine[] }> {
  stubGlobals();
  const { renderWheel } = await import("./wheel");
  const chart = minotChart();
  const root = new StubEl("div");
  renderWheel(
    root as unknown as HTMLElement,
    chart,
    selected,
    house,
    () => {},
    () => {},
  );
  return { chart, lines: aspectLines(root) };
}

/** Invert wheel point(): endpoint -> ecliptic longitude. */
function endpointLon(
  x: number,
  y: number,
  asc: number,
  cx: number,
  cy: number,
): number {
  const aDeg = (Math.atan2(cy - y, x - cx) * 180) / Math.PI;
  return norm360(aDeg - 180 + asc);
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join("+");
}

describe("Sara round 3: wheel aspect lines (James's Minot chart)", () => {
  it("charts House 10 Gemini like the screenshot", () => {
    const chart = minotChart();
    expect((chart.ascSignIndex + 9) % 12).toBe(2);
    expect(chart.aspects.length).toBe(9);
  });

  it("draws exactly one line per aspect, conjunction included", async () => {
    for (const [sel, house] of [
      ["sun", null],
      [null, 10],
    ] as const) {
      const { chart, lines } = await renderMinot(sel, house);
      expect(lines.length).toBe(chart.aspects.length);
    }
  });

  it("draws no two lines on the same coordinates", async () => {
    const { lines } = await renderMinot("sun", null);
    const keys = lines.map((l) =>
      [l.x1, l.y1, l.x2, l.y2].map((v) => v.toFixed(2)).join(","),
    );
    expect(new Set(keys).size).toBe(lines.length);
  });

  it("anchors every line on its aspect's two planets", async () => {
    stubGlobals();
    const { WHEEL_GEOMETRY } = await import("./wheel");
    const { chart, lines } = await renderMinot("sun", null);
    const { cx, cy, rAspect } = WHEEL_GEOMETRY;
    const matched = new Set<string>();
    for (const l of lines) {
      // Endpoints sit on the aspect circle.
      for (const [x, y] of [
        [l.x1, l.y1],
        [l.x2, l.y2],
      ]) {
        expect(Math.hypot(x - cx, y - cy)).toBeCloseTo(rAspect, 0);
      }
      // Endpoints recover two chart bodies forming a chart aspect.
      const lons = [
        endpointLon(l.x1, l.y1, chart.ascendant, cx, cy),
        endpointLon(l.x2, l.y2, chart.ascendant, cx, cy),
      ];
      const ids = lons.map((lon) => {
        const body = chart.bodies.find(
          (b) => Math.abs(norm360(lon - b.longitude + 180) - 180) < 0.01,
        );
        expect(body).toBeDefined();
        return body!.planet.id;
      });
      const key = pairKey(ids[0], ids[1]);
      expect(
        chart.aspects.some((h) => pairKey(h.a.id, h.b.id) === key),
      ).toBe(true);
      // Exactly one line per pair.
      expect(matched.has(key)).toBe(false);
      matched.add(key);
    }
    expect(matched.size).toBe(chart.aspects.length);
  });

  it("keeps every line visible; highlights the selection", async () => {
    const { lines } = await renderMinot("sun", null);
    for (const l of lines) expect(l.opacity).toBeGreaterThanOrEqual(0.15);
    const hot = lines.filter((l) => l.opacity === 0.95);
    // Sun touches 2 of the 9 Minot aspects.
    expect(hot.length).toBe(2);
    const h10 = await renderMinot(null, 10);
    const h10hot = h10.lines.filter((l) => l.opacity === 0.95);
    // House 10 holds Sun + Mercury: 5 aspects touch them.
    expect(h10hot.length).toBe(5);
  });

  it("no longer skips conjunctions or near-hides the web", () => {
    expect(WHEEL_SRC).not.toContain('"conjunction") continue');
    expect(WHEEL_SRC).not.toContain("0.12");
  });
});

describe("Sara round 3: rune of the day", () => {
  it("is deterministic per date and a real pouch rune", () => {
    const a = runeForDate("2026-11-20");
    const b = runeForDate("2026-11-20");
    expect(a).toEqual(b);
    expect(RUNES.map((r) => r.id)).toContain(a.id);
  });

  it("varies across dates", () => {
    const ids = new Set<string>();
    for (let m = 1; m <= 2; m++) {
      for (let d = 1; d <= 28; d++) {
        const iso = `2026-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        ids.add(runeForDate(iso).id);
      }
    }
    expect(ids.size).toBeGreaterThan(10);
  });

  it("pins a known date so drift is caught", () => {
    expect(runeForDate("1982-06-15").id).toBe("ansuz");
  });

  it("shows on the calendar day detail", () => {
    expect(CAL_VIEW).toContain("runeForDate");
    expect(CAL_VIEW).toContain("Rune of the day");
    expect(CAL_VIEW).toContain("day-rune");
    expect(STYLE).toContain(".day-rune");
  });
});

describe("Sara round 3: deck selector", () => {
  it("picks the deck from a native select on the settings page", () => {
    expect(SETTINGS_VIEW).toContain('<select id="settings-deck-select"');
    expect(SETTINGS_VIEW).not.toContain("deck-toggle");
    expect(SETTINGS_VIEW).not.toContain("deck-menu");
    // The Tarot page carries no picker; the phone draws the popup
    // in Settings.
    expect(TAROT_VIEW).not.toContain("deck-select");
    expect(TAROT_VIEW).not.toContain("deck-toggle");
    expect(TAROT_VIEW).not.toContain("deck-menu");
    expect(TAROT_VIEW).not.toContain("deck-row");
    // Picking a deck applies it.
    expect(SETTINGS_VIEW).toContain("setDeck(deck)");
  });

  it("keeps the deck select out of the custom-dropdown styles", () => {
    expect(STYLE).not.toContain(".deck-menu");
    expect(STYLE).not.toContain(".deck-toggle");
  });

  it("leaves the decks dataset alone", () => {
    expect(DECKS.length).toBe(3);
    expect(DECKS.every((d) => d.selectable)).toBe(true);
  });
});
