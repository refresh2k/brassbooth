/**
 * Today's transits: current sky computed on-device (brief section 4 —
 * local transit computation, no AI). Positions are global; the
 * observer only anchors house numbers, which transits skip.
 */
import {
  computeChart,
  SIGNS,
  type NatalChart,
} from "./ephemeris";

export function computeTransits(now: Date): NatalChart {
  return computeChart({ utc: now, latitude: 0, longitude: 0 });
}

function deg(signIndex: number, degreeInSign: number): string {
  const d = Math.floor(degreeInSign);
  const m = Math.floor((degreeInSign - d) * 60);
  return `${d}°${String(m).padStart(2, "0")}' ${SIGNS[signIndex].name}`;
}

/** One-line computed note: moon + tightest transit aspect. */
export function transitNote(transit: NatalChart): string {
  const moon = transit.bodies[1];
  const parts = [
    `Moon in ${SIGNS[moon.signIndex].name}`,
    transit.moonPhaseName,
  ];
  if (transit.aspects.length > 0) {
    const tight = transit.aspects[0];
    parts.push(
      `tightest: ${tight.a.name} ${tight.aspect.name.toLowerCase()} ` +
        `${tight.b.name} (${tight.orb.toFixed(1)}°)`,
    );
  }
  return parts.join(" · ");
}

/**
 * Cloud-bound horoscope input: approved summary + computed sky only.
 * The optional dayDraw line names the rune/crystal cast in the
 * pouch so the reading can reference it (never birth data).
 */
export function buildHoroscopeInput(
  summary: string,
  transit: NatalChart,
  dateISO: string,
  voice: string,
  dayDraw?: string,
): string {
  const lines = transit.bodies.map(
    (b) => `- ${b.planet.name}: ${deg(b.signIndex, b.degreeInSign)}`,
  );
  const aspects = transit.aspects
    .filter((a) => a.orb <= 2)
    .map(
      (a) =>
        `- ${a.a.name} ${a.aspect.name.toLowerCase()} ${a.b.name} (orb ${a.orb.toFixed(1)}°)`,
    );
  return (
    voice +
    `Write a detailed daily horoscope for ${dateISO} (200-350 words, ` +
    `second person, no AI disclaimers). Weave today's transits into the ` +
    `reading naturally for the person described below.\n\n` +
    `Profile summary:\n${summary}\n\n` +
    `Today's transits (computed positions):\n${lines.join("\n")}\n` +
    `Moon: ${transit.moonPhaseName}, ` +
    `${(transit.moonIllumination * 100).toFixed(0)}% lit\n` +
    (aspects.length > 0
      ? `Close aspects today:\n${aspects.join("\n")}`
      : "No close aspects today.") +
    `\n` +
    (dayDraw ? `\nDay's cast: ${dayDraw} Weave it in briefly.\n` : "")
  );
}
