/**
 * Offline regression tests for on-device chart computation.
 * Deterministic, no network. The key invariant: all positions are
 * GEOCENTRIC tropical longitudes — a heliocentric frame fails these.
 */
import { MoonPhase } from "astronomy-engine";
import { describe, expect, it } from "vitest";
import {
  computeChart,
  Horizon,
  makeObserver,
  meanObliquity,
  norm360,
  wholeSignHouse,
} from "./ephemeris";

const CHICAGO = { latitude: 41.8781, longitude: -87.6298 };

function angDiff(a: number, b: number): number {
  return Math.abs(norm360(a - b + 180) - 180);
}

describe("computeChart", () => {
  const epochs = [
    new Date("2000-01-01T12:00:00Z"),
    new Date("1990-06-15T04:30:00Z"),
    new Date("2026-11-11T18:00:00Z"),
  ];

  for (const epoch of epochs) {
    it(`moon elongation matches MoonPhase at ${epoch.toISOString()}`, () => {
      const chart = computeChart({ utc: epoch, ...CHICAGO });
      const sun = chart.bodies[0].longitude;
      const moon = chart.bodies[1].longitude;
      // Heliocentric Moon (≈ Earth's longitude) misses this by ~100°+.
      expect(angDiff(norm360(moon - sun), chart.moonPhaseAngle)).toBeLessThan(
        0.05,
      );
      expect(chart.moonPhaseAngle).toBeCloseTo(norm360(MoonPhase(epoch)), 6);
    });

    it(`inner planets stay near the Sun at ${epoch.toISOString()}`, () => {
      const chart = computeChart({ utc: epoch, ...CHICAGO });
      const sun = chart.bodies[0].longitude;
      const lon = (id: string): number =>
        chart.bodies.find((b) => b.planet.id === id)!.longitude;
      // Geocentric Mercury/Venus never stray far; heliocentric ones do.
      expect(angDiff(lon("mercury"), sun)).toBeLessThan(28.5);
      expect(angDiff(lon("venus"), sun)).toBeLessThan(47.5);
    });

    it(`ascendant sits on the eastern horizon at ${epoch.toISOString()}`, () => {
      const chart = computeChart({ utc: epoch, ...CHICAGO });
      const eps = (meanObliquity(epoch) * Math.PI) / 180;
      const lam = (chart.ascendant * Math.PI) / 180;
      const dec = (Math.asin(Math.sin(eps) * Math.sin(lam)) * 180) / Math.PI;
      const raDeg = norm360(
        (Math.atan2(Math.sin(lam) * Math.cos(eps), Math.cos(lam)) * 180) /
          Math.PI,
      );
      const h = Horizon(
        epoch,
        makeObserver(CHICAGO.latitude, CHICAGO.longitude),
        raDeg / 15,
        dec,
      );
      expect(Math.abs(h.altitude)).toBeLessThan(0.05);
      expect(h.azimuth).toBeGreaterThan(0);
      expect(h.azimuth).toBeLessThan(180);
    });

    it(`whole-sign houses follow the ascendant at ${epoch.toISOString()}`, () => {
      const chart = computeChart({ utc: epoch, ...CHICAGO });
      for (const b of chart.bodies) {
        expect(b.house).toBeGreaterThanOrEqual(1);
        expect(b.house).toBeLessThanOrEqual(12);
      }
      // House 1 = Ascendant sign; houses advance one sign at a time.
      // (An empty first house is normal — test the rule, not occupancy.)
      for (let h = 1; h <= 12; h++) {
        const lon = norm360(chart.ascendant + (h - 1) * 30 + 5);
        expect(wholeSignHouse(lon, chart.ascendant)).toBe(h);
      }
    });
  }
});
