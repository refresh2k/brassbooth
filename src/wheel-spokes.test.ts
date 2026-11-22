import { describe, expect, it } from "vitest";
import {
  computeChart,
  norm360,
  type NatalChart,
  type PlanetId,
} from "./ephemeris";

/** Sara's chart: 1981-06-15 02:00 CDT, Lafayette LA (James's screenshot). */
function saraChart(): NatalChart {
  return computeChart({
    utc: new Date("1981-06-15T07:00:00Z"),
    latitude: 30.2241,
    longitude: -92.0198,
  });
}

// --- Minimal DOM stub (same shape as round3.test.ts). -----------------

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

interface WheelLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  width: number;
  opacity: number | null;
  cls: string;
}

function allLines(root: StubEl): WheelLine[] {
  const out: WheelLine[] = [];
  const walk = (el: StubEl): void => {
    if (el.tagName === "line") {
      const op = el.attrs.get("opacity");
      out.push({
        x1: Number(el.attrs.get("x1")),
        y1: Number(el.attrs.get("y1")),
        x2: Number(el.attrs.get("x2")),
        y2: Number(el.attrs.get("y2")),
        stroke: el.attrs.get("stroke") ?? "",
        width: Number(el.attrs.get("stroke-width")),
        opacity: op === undefined ? null : Number(op),
        cls: el.attrs.get("class") ?? "",
      });
    }
    for (const c of el.children) walk(c);
  };
  walk(root);
  return out;
}

async function renderSara(
  selected: PlanetId | null,
  house: number | null,
): Promise<{ chart: NatalChart; lines: WheelLine[] }> {
  stubGlobals();
  const { renderWheel } = await import("./wheel");
  const chart = saraChart();
  const root = new StubEl("div");
  renderWheel(
    root as unknown as HTMLElement,
    chart,
    selected,
    house,
    () => {},
    () => {},
  );
  return { chart, lines: allLines(root) };
}

/** Mirror of wheel point(): longitude + radius -> SVG coords. */
function wheelPoint(
  lon: number,
  asc: number,
  r: number,
  cx: number,
  cy: number,
): [number, number] {
  const a = (180 + (lon - asc)) * (Math.PI / 180);
  return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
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

async function geometry(): Promise<{
  cx: number;
  cy: number;
  rAspect: number;
  rInner: number;
  rBandIn: number;
}> {
  stubGlobals();
  const { WHEEL_GEOMETRY } = await import("./wheel");
  return WHEEL_GEOMETRY;
}

describe("wheel house spokes (Sara's chart)", () => {
  it("draws exactly 12 spokes at the sign-boundary angles", async () => {
    const { cx, cy, rInner, rBandIn } = await geometry();
    const { chart, lines } = await renderSara("sun", null);
    const spokes = lines.filter((l) => l.cls.includes("house-spoke"));
    expect(spokes.length).toBe(12);
    // Each sign boundary s*30 owns exactly one spoke, running from
    // the inner circle out to the band.
    for (let s = 0; s < 12; s++) {
      const [ix, iy] = wheelPoint(s * 30, chart.ascendant, rInner, cx, cy);
      const [ox, oy] = wheelPoint(s * 30, chart.ascendant, rBandIn, cx, cy);
      const matches = spokes.filter(
        (l) =>
          Math.abs(l.x1 - ix) < 0.01 &&
          Math.abs(l.y1 - iy) < 0.01 &&
          Math.abs(l.x2 - ox) < 0.01 &&
          Math.abs(l.y2 - oy) < 0.01,
      );
      expect(matches.length).toBe(1);
    }
  });

  it("styles spokes readable but distinct from degree ticks", async () => {
    const { lines } = await renderSara("sun", null);
    const spokes = lines.filter((l) => l.cls.includes("house-spoke"));
    expect(spokes.length).toBe(12);
    for (const l of spokes) {
      expect(l.stroke).toBe("rgba(201, 162, 39, 0.55)");
      expect(l.width).toBe(1.2);
      // Spokes must not carry an opacity attribute: only aspect
      // chords do, so the round-3 chord count keeps holding.
      expect(l.opacity).toBeNull();
    }
  });

  it("keeps band dividers aligned with the spokes", async () => {
    const { cx, cy, rBandIn } = await geometry();
    const { chart, lines } = await renderSara("sun", null);
    // Dividers: faint 1px lines with an endpoint on the band's inner
    // edge at a sign-boundary angle. (Planet ticks are also faint
    // 1px but never touch radius 152.)
    for (let s = 0; s < 12; s++) {
      const [ex, ey] = wheelPoint(s * 30, chart.ascendant, rBandIn, cx, cy);
      const matches = lines.filter(
        (l) =>
          l.cls === "" &&
          l.stroke === "rgba(201, 162, 39, 0.35)" &&
          l.width === 1 &&
          Math.hypot(l.x2 - ex, l.y2 - ey) < 0.01,
      );
      expect(matches.length).toBe(1);
    }
  });

  it("has no NaN coordinates and no duplicate endpoint pairs", async () => {
    const { lines } = await renderSara("sun", 3);
    expect(lines.length).toBeGreaterThan(100);
    for (const l of lines) {
      for (const v of [l.x1, l.y1, l.x2, l.y2]) expect(Number.isNaN(v)).toBe(false);
    }
    const keys = lines.map((l) =>
      [l.x1, l.y1, l.x2, l.y2].map((v) => v.toFixed(2)).join(","),
    );
    expect(new Set(keys).size).toBe(lines.length);
  });

  it("draws exactly one chord per aspect (round-3 invariant)", async () => {
    const { cx, cy, rAspect } = await geometry();
    const { chart, lines } = await renderSara("sun", null);
    const chords = lines.filter((l) => l.opacity !== null);
    expect(chords.length).toBe(chart.aspects.length);
    const matched = new Set<string>();
    for (const l of chords) {
      for (const [x, y] of [
        [l.x1, l.y1],
        [l.x2, l.y2],
      ]) {
        expect(Math.hypot(x - cx, y - cy)).toBeCloseTo(rAspect, 0);
      }
      const ids = [l.x1, l.x2].map((x, i) => {
        const y = i === 0 ? l.y1 : l.y2;
        const lon = endpointLon(x, y, chart.ascendant, cx, cy);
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
      expect(matched.has(key)).toBe(false);
      matched.add(key);
    }
    expect(matched.size).toBe(chart.aspects.length);
  });

  it("whispers the unselected web: dim chords at 0.15/1.25, hot at 0.95/1.6", async () => {
    const { lines } = await renderSara("sun", null);
    const chords = lines.filter((l) => l.opacity !== null);
    expect(chords.length).toBeGreaterThan(0);
    const hot = chords.filter((l) => l.opacity === 0.95);
    const dim = chords.filter((l) => l.opacity === 0.15);
    expect(hot.length).toBeGreaterThan(0);
    expect(dim.length).toBeGreaterThan(0);
    expect(hot.length + dim.length).toBe(chords.length);
    for (const l of dim) {
      expect(l.width).toBe(1.25);
      expect(l.stroke).toBe("#c9a227");
    }
    for (const l of hot) {
      expect(l.width).toBe(1.6);
      expect(l.stroke).toBe("#e6c87a");
    }
  });

  it("highlights exactly the selected house's two boundary spokes", async () => {
    const { cx, cy } = await geometry();
    for (let house = 1; house <= 12; house++) {
      const { chart, lines } = await renderSara("sun", house);
      const spokes = lines.filter((l) => l.cls.includes("house-spoke"));
      const lit = spokes.filter((l) => l.cls.includes("selected"));
      expect(lit.length).toBe(2);
      const si = (chart.ascSignIndex + house - 1) % 12;
      const lons = lit
        .map((l) => endpointLon(l.x2, l.y2, chart.ascendant, cx, cy))
        .sort((a, b) => a - b);
      const expected = [si * 30, ((si + 1) % 12) * 30].sort((a, b) => a - b);
      expect(lons[0]).toBeCloseTo(expected[0], 0);
      expect(lons[1]).toBeCloseTo(expected[1], 0);
      for (const l of lit) {
        expect(l.stroke).toBe("#e6c87a");
        expect(l.width).toBe(1.6);
      }
    }
  });

  it("leaves every spoke unlit when no house is selected", async () => {
    const { lines } = await renderSara("sun", null);
    const lit = lines.filter(
      (l) => l.cls.includes("house-spoke") && l.cls.includes("selected"),
    );
    expect(lit.length).toBe(0);
  });
});
