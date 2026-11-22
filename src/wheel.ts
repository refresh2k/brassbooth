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

/** Wheel geometry for tests: center, aspect-web radius, spoke span. */
export const WHEEL_GEOMETRY = {
  cx: CX,
  cy: CY,
  rAspect: R_ASPECT,
  rInner: R_INNER,
  rBandIn: R_BAND_IN,
};

const GOLD = "#c9a227";
const GOLD_LIGHT = "#e6c87a";
const GOLD_FAINT = "rgba(201, 162, 39, 0.35)";
const GOLD_DIM = "rgba(201, 162, 39, 0.16)";
/** House spokes: stronger than the faint band dividers, softer than glyphs. */
const GOLD_SPOKE = "rgba(201, 162, 39, 0.55)";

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
    viewBox: "-26 -26 492 492",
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

  // Grimoire astrolabe: a static degree ring (0°–360° with cardinal
  // needles) plus a slow ambient orbit ring. Decorative only — every
  // radius derives from CX/CY, so the overlay stays concentric and
  // scales with the wheel. Colors come from grimoire-layer.css.
  const ASTRO_R = 212;
  const astroPoint = (deg: number, r: number): [number, number] => {
    const a = (deg * Math.PI) / 180;
    return [CX + r * Math.sin(a), CY - r * Math.cos(a)];
  };
  const degrees = el("g", { class: "astrolabe-degrees" });
  degrees.append(
    el("circle", {
      cx: String(CX),
      cy: String(CY),
      r: String(ASTRO_R),
      class: "astro-hairline",
    }),
  );
  for (let d = 0; d < 360; d += 5) {
    if (d % 90 === 0) continue; // cardinals carry needles instead
    const major = d % 30 === 0;
    const [x1, y1] = astroPoint(d, ASTRO_R);
    const [x2, y2] = astroPoint(d, major ? ASTRO_R + 7 : ASTRO_R + 4);
    degrees.append(
      line(x1, y1, x2, y2, "currentColor", 1, {
        class: `astro-tick${major ? " major" : ""}`,
      }),
    );
  }
  for (let d = 0; d < 360; d += 30) {
    const [lx, ly] = astroPoint(d, ASTRO_R + 17);
    const label = text(lx, ly + 3, `${d}°`, 8, "currentColor");
    label.classList.add("astro-degree");
    degrees.append(label);
  }
  for (const d of [0, 90, 180, 270]) {
    const [nx1, ny1] = astroPoint(d, ASTRO_R - 3);
    const [nx2, ny2] = astroPoint(d, ASTRO_R + 7);
    degrees.append(
      line(nx1, ny1, nx2, ny2, "currentColor", 1.6, {
        class: "astro-needle",
      }),
    );
    const a = (d * Math.PI) / 180;
    const ux = Math.sin(a);
    const uy = -Math.cos(a);
    const vx = Math.cos(a);
    const vy = Math.sin(a);
    const [tx, ty] = astroPoint(d, ASTRO_R + 9.5);
    const tip = (du: number, dv: number): string =>
      `${(tx + ux * du + vx * dv).toFixed(1)},${(ty + uy * du + vy * dv).toFixed(1)}`;
    degrees.append(
      el("polygon", {
        points: `${tip(3, 0)} ${tip(0, 2.2)} ${tip(-3, 0)} ${tip(0, -2.2)}`,
        class: "astro-needle-tip",
      }),
    );
  }
  svg.append(degrees);
  const orbit = el("g", { class: "astrolabe-orbit-a" });
  orbit.append(
    el("circle", {
      cx: String(CX),
      cy: String(CY),
      r: "237",
      class: "astro-orbit-ring",
    }),
  );
  for (const d of [45, 135, 225, 315]) {
    const [sx, sy] = astroPoint(d, 237);
    const star = el("g", {
      transform: `translate(${sx.toFixed(1)},${sy.toFixed(1)})`,
    });
    star.append(
      el("rect", {
        x: "-3.5",
        y: "-3.5",
        width: "7",
        height: "7",
        class: "astro-star",
      }),
      el("rect", {
        x: "-3.5",
        y: "-3.5",
        width: "7",
        height: "7",
        class: "astro-star",
        transform: "rotate(45)",
      }),
    );
    orbit.append(star);
  }
  svg.append(orbit);

  // Selected house h fills sign (ascSignIndex + h - 1) % 12, so its
  // two boundary spokes sit at that sign's edges.
  const selectedSign =
    selectedHouse === null
      ? -1
      : (chart.ascSignIndex + selectedHouse - 1) % 12;

  // Sign dividers, house spokes, degree ticks, sign glyphs, house numbers.
  for (let s = 0; s < 12; s++) {
    const [x1, y1] = point(s * 30, asc, R_BAND_OUT);
    const [x2, y2] = point(s * 30, asc, R_BAND_IN);
    svg.append(line(x1, y1, x2, y2, GOLD_FAINT, 1));
    // House spoke: Whole Sign boundaries are the sign boundaries, so
    // each spoke shares its divider's angle and runs from the inner
    // circle out to the band, dividing the interior into 12 houses.
    // Spokes carry no opacity attribute — only aspect chords do — so
    // the round-3 one-chord-per-aspect invariant keeps holding.
    const spokeHot =
      selectedSign >= 0 &&
      (s === selectedSign || s === (selectedSign + 1) % 12);
    const [sx1, sy1] = point(s * 30, asc, R_INNER);
    const [sx2, sy2] = point(s * 30, asc, R_BAND_IN);
    svg.append(
      line(
        sx1,
        sy1,
        sx2,
        sy2,
        spokeHot ? GOLD_LIGHT : GOLD_SPOKE,
        spokeHot ? 1.6 : 1.2,
        { class: `house-spoke${spokeHot ? " selected" : ""}` },
      ),
    );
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

  // Aspect lines: every aspect draws exactly one chord between its
  // two planets' longitudes on the aspect circle — conjunctions
  // included (their endpoints sit up to 8° apart, so the short chord
  // reads fine). Non-highlighted lines stay readable at 0.6: a
  // selection is always active, so dimming them to near-invisible
  // hid most of the web and left each highlighted fan looking like
  // one line drawn several times.
  const touchesSelected = (a: PlanetId, b: PlanetId): boolean =>
    (selected !== null && (a === selected || b === selected)) ||
    housePlanets.has(a) ||
    housePlanets.has(b);
  for (const hit of chart.aspects) {
    const a = chart.bodies.find((b) => b.planet.id === hit.a.id)!;
    const b = chart.bodies.find((b) => b.planet.id === hit.b.id)!;
    const [x1, y1] = point(a.longitude, asc, R_ASPECT);
    const [x2, y2] = point(b.longitude, asc, R_ASPECT);
    const hot = touchesSelected(hit.a.id, hit.b.id);
    svg.append(
      line(x1, y1, x2, y2, hot ? GOLD_LIGHT : GOLD, hot ? 1.6 : 1.25, {
        opacity: hot ? "0.95" : "0.6",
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
