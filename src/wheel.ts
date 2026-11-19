/**
 * Natal wheel: gold line-art SVG on dark (brief section 7).
 * Ascendant at the left horizon, houses run counterclockwise.
 * Tap a planet to highlight its aspect lines.
 */

import {
  norm360,
  SIGNS,
  wholeSignHouse,
  type AspectKind,
  type NatalChart,
  type PlanetId,
} from "./ephemeris";

const NS = "http://www.w3.org/2000/svg";
const CX = 220;
const CY = 220;
const RAD = Math.PI / 180;

const R_RIM = 190;
const R_BAND_OUT = 184;
const R_BAND_IN = 152;
const R_SIGN = 170;
const R_HOUSE = 156;
const R_TICK_OUT = 148;
const R_ASPECT = 100;
const R_INNER = 34;

const GOLD = "#c9a227";
const GOLD_LIGHT = "#e6c87a";
const GOLD_FAINT = "rgba(201, 162, 39, 0.35)";
const GOLD_DIM = "rgba(201, 162, 39, 0.16)";

// Larger tap targets on phone viewports; desktop unchanged.
const ROOMY_TOUCH =
  typeof window !== "undefined" &&
  window.matchMedia("(max-width: 560px)").matches;
const PLANET_HIT_R = ROOMY_TOUCH ? 19 : 13;
const HOUSE_HIT_R = ROOMY_TOUCH ? 17 : 11;

const HARD_ASPECTS: AspectKind[] = ["square", "opposition"];

function el(tag: string, attrs: Record<string, string> = {}): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node as SVGElement;
}

function point(lon: number, asc: number, r: number): [number, number] {
  const a = (180 + (lon - asc)) * RAD;
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
}

function text(
  x: number,
  y: number,
  content: string,
  size: number,
  fill: string,
  anchor = "middle",
): SVGElement {
  const t = el("text", {
    x: String(x),
    y: String(y),
    "text-anchor": anchor,
    "font-size": String(size),
    fill,
  });
  t.textContent = content;
  return t;
}

function line(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  stroke: string,
  width: number,
  extra: Record<string, string> = {},
): SVGElement {
  return el("line", {
    x1: String(x1),
    y1: String(y1),
    x2: String(x2),
    y2: String(y2),
    stroke,
    "stroke-width": String(width),
    ...extra,
  });
}

function circle(r: number, stroke: string, width: number): SVGElement {
  return el("circle", {
    cx: String(CX),
    cy: String(CY),
    r: String(r),
    fill: "none",
    stroke,
    "stroke-width": String(width),
  });
}

export function renderWheel(
  container: HTMLElement,
  chart: NatalChart,
  selected: PlanetId | null,
  selectedHouse: number | null,
  onSelect: (id: PlanetId) => void,
  onHouse: (house: number) => void,
): void {
  const asc = chart.ascendant;
  const housePlanets =
    selectedHouse === null
      ? new Set<PlanetId>()
      : new Set(
          chart.bodies
            .filter((b) => b.house === selectedHouse)
            .map((b) => b.planet.id),
        );
  const svg = el("svg", {
    viewBox: "0 0 440 440",
    role: "img",
    "aria-label": "Natal chart wheel",
  }) as SVGSVGElement;
  svg.classList.add("wheel");

  // Rings.
  svg.append(circle(R_RIM, GOLD_FAINT, 1));
  svg.append(circle(R_BAND_OUT, GOLD_FAINT, 1));
  svg.append(circle(R_BAND_IN, GOLD_FAINT, 1));
  svg.append(circle(R_ASPECT, GOLD_DIM, 1));
  svg.append(circle(R_INNER, GOLD_FAINT, 1));

  // Sign dividers, degree ticks, sign glyphs, house numbers.
  for (let s = 0; s < 12; s++) {
    const [x1, y1] = point(s * 30, asc, R_BAND_OUT);
    const [x2, y2] = point(s * 30, asc, R_BAND_IN);
    svg.append(line(x1, y1, x2, y2, GOLD_FAINT, 1));
    for (let d = 5; d < 30; d += 5) {
      const [tx1, ty1] = point(s * 30 + d, asc, R_BAND_IN + 5);
      const [tx2, ty2] = point(s * 30 + d, asc, R_BAND_IN);
      svg.append(line(tx1, ty1, tx2, ty2, GOLD_DIM, 1));
    }
    const [gx, gy] = point(s * 30 + 15, asc, R_SIGN);
    const glyph = text(gx, gy + 5, SIGNS[s].glyph, 14, GOLD);
    svg.append(glyph);
    const [hx, hy] = point(s * 30 + 15, asc, R_HOUSE);
    const house = wholeSignHouse(s * 30 + 15, asc);
    const hg = el("g", {
      class: `house${selectedHouse === house ? " selected" : ""}`,
      tabindex: "0",
      role: "button",
      "aria-label": `Select house ${house}`,
    });
    hg.append(
      el("circle", {
        cx: String(hx),
        cy: String(hy),
        r: String(HOUSE_HIT_R),
        fill: "transparent",
      }),
    );
    hg.append(
      text(
        hx,
        hy + 3,
        String(house),
        selectedHouse === house ? 11 : 8.5,
        selectedHouse === house ? GOLD_LIGHT : GOLD_FAINT,
      ),
    );
    hg.addEventListener("click", () => onHouse(house));
    hg.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onHouse(house);
      }
    });
    svg.append(hg);
  }

  // ASC / MC rim markers.
  for (const [label, lon] of [
    ["ASC", asc],
    ["MC", chart.mc],
  ] as const) {
    const [ox, oy] = point(lon, asc, R_RIM + 2);
    const [ix, iy] = point(lon, asc, R_BAND_OUT);
    svg.append(line(ox, oy, ix, iy, GOLD, 1.5));
    const [lx, ly] = point(lon, asc, R_RIM + 14);
    svg.append(text(lx, ly + 3, label, 9, GOLD));
  }

  // Planet lanes: spread crowded glyphs across radii, ticks stay true.
  const LANES = [132, 112, 94];
  const ordered = [...chart.bodies].sort((a, b) => a.longitude - b.longitude);
  const laneOf = new Map<PlanetId, number>();
  const placed: { lon: number; lane: number }[] = [];
  for (const b of ordered) {
    let lane = LANES[0];
    for (const candidate of LANES) {
      const clash = placed.some(
        (p) =>
          p.lane === candidate &&
          Math.abs(norm360(b.longitude - p.lon + 180) - 180) < 4.5,
      );
      if (!clash) {
        lane = candidate;
        break;
      }
    }
    laneOf.set(b.planet.id, lane);
    placed.push({ lon: b.longitude, lane });
  }

  // Aspect lines (conjunctions coincide — listed in the panel, not drawn).
  const touchesSelected = (a: PlanetId, b: PlanetId): boolean =>
    (selected !== null && (a === selected || b === selected)) ||
    housePlanets.has(a) ||
    housePlanets.has(b);
  const dimmed = selected !== null || selectedHouse !== null;
  for (const hit of chart.aspects) {
    if (hit.aspect.kind === "conjunction") continue;
    const a = chart.bodies.find((b) => b.planet.id === hit.a.id)!;
    const b = chart.bodies.find((b) => b.planet.id === hit.b.id)!;
    const [x1, y1] = point(a.longitude, asc, R_ASPECT);
    const [x2, y2] = point(b.longitude, asc, R_ASPECT);
    const hot = touchesSelected(hit.a.id, hit.b.id);
    svg.append(
      line(x1, y1, x2, y2, hot ? GOLD_LIGHT : GOLD, hot ? 1.6 : 1, {
        opacity: !dimmed ? "0.4" : hot ? "0.95" : "0.12",
        ...(HARD_ASPECTS.includes(hit.aspect.kind)
          ? { "stroke-dasharray": "4 3" }
          : {}),
      }),
    );
  }

  // Planet ticks + selectable glyphs.
  for (const b of chart.bodies) {
    const [ox, oy] = point(b.longitude, asc, R_TICK_OUT);
    const lane = laneOf.get(b.planet.id)!;
    const [ix, iy] = point(b.longitude, asc, lane + 8);
    svg.append(line(ox, oy, ix, iy, GOLD_FAINT, 1));

    const [gx, gy] = point(b.longitude, asc, lane);
    const g = el("g", {
      class: `planet${selected === b.planet.id ? " selected" : ""}`,
      tabindex: "0",
      role: "button",
      "aria-label": `Select ${b.planet.name}`,
    });
    const hit = el("circle", {
      cx: String(gx),
      cy: String(gy),
      r: String(PLANET_HIT_R),
      fill: "transparent",
    });
    const glyph = text(
      gx,
      gy + 6,
      b.planet.glyph,
      selected === b.planet.id ? 19 : 17,
      selected === b.planet.id ? GOLD_LIGHT : GOLD,
    );
    glyph.classList.add("planet-glyph");
    g.append(hit, glyph);
    g.addEventListener("click", () => onSelect(b.planet.id));
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(b.planet.id);
      }
    });
    svg.append(g);
  }

  container.replaceChildren(svg);
}
