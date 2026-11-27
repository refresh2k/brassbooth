/**
 * Timing calendar math (brief section 3.6): month grids, moon glyphs,
 * good-day flags, and one-line day suggestions — all computed
 * on-device from transit positions. No AI.
 */
import { computeTransits } from "./transits";
import type { NatalChart } from "./ephemeris";

export interface DaySky {
  dateISO: string;
  transit: NatalChart;
}

/** Noon-UTC transit snapshot for a calendar date. */
export function daySky(dateISO: string): DaySky {
  const transit = computeTransits(new Date(`${dateISO}T12:00:00Z`));
  return { dateISO, transit };
}

const QUARTER_GLYPHS = ["●", "●", "◐", "◐", "○", "○", "◑", "◑"];

/** Monochrome moon glyph for the phase angle. */
export function moonGlyph(phaseAngle: number): string {
  const idx = Math.floor((((phaseAngle + 22.5) % 360) + 360) % 360 / 45);
  return QUARTER_GLYPHS[idx];
}

/** True within ~half a day of new or full moon. */
export function isLunation(angle: number): boolean {
  const d = Math.abs(((angle + 180) % 360) - 180);
  return Math.min(d, 360 - d) < 6 || Math.abs(d - 180) < 6;
}

const BENEFICS = new Set(["venus", "jupiter", "sun", "moon"]);

/**
 * Good day: a partile harmonious aspect (orb ≤ 0.5°) touching a
 * benefic, or a lunation. Returns the reason, or null.
 */
export function goodDayReason(transit: NatalChart): string | null {
  if (isLunation(transit.moonPhaseAngle)) {
    return transit.moonPhaseAngle < 90 || transit.moonPhaseAngle > 270
      ? "New Moon"
      : "Full Moon";
  }
  const hit = transit.aspects.find(
    (a) =>
      a.orb <= 0.5 &&
      (a.aspect.kind === "trine" || a.aspect.kind === "sextile") &&
      (BENEFICS.has(a.a.id) || BENEFICS.has(a.b.id)),
  );
  return hit
    ? `${hit.a.name} ${hit.aspect.name.toLowerCase()} ${hit.b.name}`
    : null;
}

const PLANET_VERBS: Record<string, string> = {
  venus: "love and money",
  jupiter: "luck and largesse",
  mercury: "messages and deals",
  mars: "bold moves",
  saturn: "duty and foundations",
  moon: "moods and gut calls",
  sun: "vitality and visibility",
  uranus: "surprises",
  neptune: "dreams and schemes",
  pluto: "power plays",
};

/** One-line computed suggestion for the day. */
export function daySuggestion(day: DaySky): string {
  const { transit } = day;
  if (isLunation(transit.moonPhaseAngle)) {
    return transit.moonPhaseAngle < 90 || transit.moonPhaseAngle > 270
      ? "Good day for beginnings — plant something."
      : "Good day for culminations — harvest or release.";
  }
  const soft = transit.aspects.find(
    (a) => a.aspect.kind === "trine" || a.aspect.kind === "sextile",
  );
  if (soft && soft.orb <= 2) {
    const topic =
      PLANET_VERBS[soft.a.id] ?? PLANET_VERBS[soft.b.id] ?? "steady routine";
    return `Good day for ${topic} — ${soft.a.name} ${soft.aspect.name.toLowerCase()} ${soft.b.name}.`;
  }
  const hard = transit.aspects.find(
    (a) => a.aspect.kind === "square" || a.aspect.kind === "opposition",
  );
  if (hard && hard.orb <= 1.5) {
    return (
      `A tense day — work with it, not against it — ${hard.a.name} ` +
      `${hard.aspect.name.toLowerCase()} ${hard.b.name}.`
    );
  }
  return "A quiet, steady day — nothing pressing in the sky.";
}

export type MonthWeek = (string | null)[];

/** Sunday-first month grid of dateISOs (null = padding). */
export function monthGrid(year: number, month: number): MonthWeek[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weeks: MonthWeek[] = [];
  let week: MonthWeek = new Array(first.getUTCDay()).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    week.push(iso);
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length > 0) {
    while (week.length < 7) week.push(null);
    weeks.push(week);
  }
  return weeks;
}
