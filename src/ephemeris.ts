/**
 * On-device natal chart computation (brief section 3.4, 4).
 *
 * Planet positions, Ascendant, MC, aspects, and moon phase are computed
 * locally with `astronomy-engine` — deterministic math, no AI. The LLM
 * never computes ephemeris data; it only interprets these positions
 * (step 4). Houses use the Whole Sign system: House 1 = Ascendant sign.
 *
 * All positions are geocentric tropical ecliptic longitudes of date,
 * the standard for modern natal astrology.
 */

import {
  Body,
  Ecliptic,
  EclipticGeoMoon,
  GeoVector,
  Horizon,
  MoonPhase,
  Observer,
  SiderealTime,
  SunPosition,
} from "astronomy-engine";

export type PlanetId =
  | "sun"
  | "moon"
  | "mercury"
  | "venus"
  | "mars"
  | "jupiter"
  | "saturn"
  | "uranus"
  | "neptune"
  | "pluto";

export interface PlanetMeta {
  id: PlanetId;
  name: string;
  glyph: string;
  body: Body;
}

export const PLANETS: PlanetMeta[] = [
  { id: "sun", name: "Sun", glyph: "☉", body: Body.Sun },
  { id: "moon", name: "Moon", glyph: "☽", body: Body.Moon },
  { id: "mercury", name: "Mercury", glyph: "☿", body: Body.Mercury },
  { id: "venus", name: "Venus", glyph: "♀", body: Body.Venus },
  { id: "mars", name: "Mars", glyph: "♂", body: Body.Mars },
  { id: "jupiter", name: "Jupiter", glyph: "♃", body: Body.Jupiter },
  { id: "saturn", name: "Saturn", glyph: "♄", body: Body.Saturn },
  { id: "uranus", name: "Uranus", glyph: "♅", body: Body.Uranus },
  { id: "neptune", name: "Neptune", glyph: "♆", body: Body.Neptune },
  { id: "pluto", name: "Pluto", glyph: "♇", body: Body.Pluto },
];

export interface SignMeta {
  name: string;
  /** Text-presentation glyph (U+FE0E keeps monochrome line style). */
  glyph: string;
}

export const SIGNS: SignMeta[] = [
  { name: "Aries", glyph: "♈︎" },
  { name: "Taurus", glyph: "♉︎" },
  { name: "Gemini", glyph: "♊︎" },
  { name: "Cancer", glyph: "♋︎" },
  { name: "Leo", glyph: "♌︎" },
  { name: "Virgo", glyph: "♍︎" },
  { name: "Libra", glyph: "♎︎" },
  { name: "Scorpio", glyph: "♏︎" },
  { name: "Sagittarius", glyph: "♐︎" },
  { name: "Capricorn", glyph: "♑︎" },
  { name: "Aquarius", glyph: "♒︎" },
  { name: "Pisces", glyph: "♓︎" },
];

export type AspectKind =
  | "conjunction"
  | "sextile"
  | "square"
  | "trine"
  | "opposition";

export interface AspectMeta {
  kind: AspectKind;
  name: string;
  glyph: string;
  angle: number;
  orb: number;
}

export const ASPECTS: AspectMeta[] = [
  { kind: "conjunction", name: "Conjunction", glyph: "☌", angle: 0, orb: 8 },
  { kind: "sextile", name: "Sextile", glyph: "⚹", angle: 60, orb: 4 },
  { kind: "square", name: "Square", glyph: "□", angle: 90, orb: 6 },
  { kind: "trine", name: "Trine", glyph: "△", angle: 120, orb: 6 },
  { kind: "opposition", name: "Opposition", glyph: "☍", angle: 180, orb: 8 },
];

export interface BirthMoment {
  /** Birth instant in UTC. */
  utc: Date;
  latitude: number;
  longitude: number;
}

export interface PlanetPosition {
  planet: PlanetMeta;
  /** Tropical ecliptic longitude of date, [0, 360). */
  longitude: number;
  signIndex: number;
  degreeInSign: number;
  /** Whole Sign house number, 1–12. */
  house: number;
}

export interface AspectHit {
  a: PlanetMeta;
  b: PlanetMeta;
  aspect: AspectMeta;
  /** How far from exact, in degrees. */
  orb: number;
}

export interface NatalChart {
  bodies: PlanetPosition[];
  ascendant: number;
  ascSignIndex: number;
  mc: number;
  moonPhaseAngle: number;
  moonPhaseName: string;
  moonIllumination: number;
  aspects: AspectHit[];
}

export function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Mean obliquity of the ecliptic (Meeus/IAU), in degrees. */
export function meanObliquity(date: Date): number {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const t = (jd - 2451545.0) / 36525;
  const arcsec =
    84381.448 - 46.8150 * t - 0.00059 * t * t + 0.001813 * t * t * t;
  return arcsec / 3600;
}

/** Local sidereal time in degrees (GAST + east longitude). */
export function localSiderealTime(date: Date, longitude: number): number {
  return norm360(SiderealTime(date) * 15 + longitude);
}

/**
 * Ascendant (tropical ecliptic longitude of the eastern horizon).
 * Standard closed form; verified against the library's own
 * horizon transform (altitude of the Asc point ≈ 0).
 */
export function ascendant(
  lstDeg: number,
  latitude: number,
  obliquityDeg: number,
): number {
  const rad = Math.PI / 180;
  const theta = lstDeg * rad;
  const phi = latitude * rad;
  const eps = obliquityDeg * rad;
  const asc = Math.atan2(
    Math.cos(theta),
    -(Math.sin(theta) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps)),
  );
  return norm360(asc / rad);
}

/** Midheaven (tropical ecliptic longitude culminating). */
export function midheaven(lstDeg: number, obliquityDeg: number): number {
  const rad = Math.PI / 180;
  const theta = lstDeg * rad;
  const eps = obliquityDeg * rad;
  return norm360(Math.atan2(Math.tan(theta), Math.cos(eps)) / rad);
}

const MOON_PHASE_NAMES = [
  "New Moon",
  "Waxing Crescent",
  "First Quarter",
  "Waxing Gibbous",
  "Full Moon",
  "Waning Gibbous",
  "Last Quarter",
  "Waning Crescent",
];

export function moonPhaseName(angle: number): string {
  return MOON_PHASE_NAMES[Math.floor(norm360(angle + 22.5) / 45)];
}

function eclipticLongitude(body: Body, date: Date): number {
  // Geocentric paths only. (EclipticLongitude() is heliocentric —
  // wrong frame for natal charts.)
  if (body === Body.Sun) return norm360(SunPosition(date).elon);
  if (body === Body.Moon) return norm360(EclipticGeoMoon(date).lon);
  return norm360(Ecliptic(GeoVector(body, date, true)).elon);
}

/** Whole Sign house of a longitude given the Ascendant. */
export function wholeSignHouse(longitude: number, asc: number): number {
  const s = Math.floor(norm360(longitude) / 30);
  const a = Math.floor(norm360(asc) / 30);
  return ((s - a + 12) % 12) + 1;
}

function findAspects(bodies: PlanetPosition[]): AspectHit[] {
  const hits: AspectHit[] = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      const sep = Math.abs(norm360(a.longitude - b.longitude + 180) - 180);
      for (const aspect of ASPECTS) {
        const orb = Math.abs(sep - aspect.angle);
        if (orb <= aspect.orb) {
          hits.push({ a: a.planet, b: b.planet, aspect, orb });
          break;
        }
      }
    }
  }
  return hits.sort((x, y) => x.orb - y.orb);
}

export function computeChart(moment: BirthMoment): NatalChart {
  const { utc, latitude, longitude } = moment;
  const lst = localSiderealTime(utc, longitude);
  const eps = meanObliquity(utc);
  const asc = ascendant(lst, latitude, eps);
  const mc = midheaven(lst, eps);

  const bodies: PlanetPosition[] = PLANETS.map((planet) => {
    const lon = eclipticLongitude(planet.body, utc);
    const signIndex = Math.floor(lon / 30);
    return {
      planet,
      longitude: lon,
      signIndex,
      degreeInSign: lon - signIndex * 30,
      house: wholeSignHouse(lon, asc),
    };
  });

  const moonPhaseAngle = norm360(MoonPhase(utc));
  const moonIllumination =
    (1 - Math.cos((moonPhaseAngle * Math.PI) / 180)) / 2;

  return {
    bodies,
    ascendant: asc,
    ascSignIndex: Math.floor(asc / 30),
    mc,
    moonPhaseAngle,
    moonPhaseName: moonPhaseName(moonPhaseAngle),
    moonIllumination,
    aspects: findAspects(bodies),
  };
}

/** Observer for horizon cross-checks of the Ascendant. */
export function makeObserver(latitude: number, longitude: number): Observer {
  return new Observer(latitude, longitude, 0);
}

export { Horizon };
