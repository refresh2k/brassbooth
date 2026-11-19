import { describe, expect, it } from "vitest";
import {
  daySky,
  daySuggestion,
  goodDayReason,
  isLunation,
  monthGrid,
  moonGlyph,
} from "./calendar";

describe("calendar math", () => {
  it("builds a Sunday-first grid", () => {
    // Nov 1 2026 is a Sunday.
    const weeks = monthGrid(2026, 11);
    expect(weeks[0][0]).toBe("2026-11-01");
    expect(weeks.length).toBe(5);
    expect(weeks[3][6]).toBe("2026-11-28");
    expect(weeks[4].slice(0, 2)).toEqual(["2026-11-29", "2026-11-30"]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(30);
  });

  it("maps moon phases to monochrome glyphs", () => {
    expect(moonGlyph(0)).toBe("●");
    expect(moonGlyph(90)).toBe("◐");
    expect(moonGlyph(180)).toBe("○");
    expect(moonGlyph(270)).toBe("◑");
  });

  it("spots the Jan 2000 new moon and suggests beginnings", () => {
    const day = daySky("2000-01-06");
    expect(isLunation(day.transit.moonPhaseAngle)).toBe(true);
    expect(daySuggestion(day)).toMatch(/beginnings/i);
  });

  it("always produces a suggestion line", () => {
    for (const iso of ["2026-11-12", "2026-12-25", "1990-06-15"]) {
      expect(daySuggestion(daySky(iso)).length).toBeGreaterThan(10);
    }
  });

  it("flags good days with a reason or null", () => {
    let flagged = 0;
    for (let d = 1; d <= 28; d++) {
      const iso = `2026-11-${String(d).padStart(2, "0")}`;
      if (goodDayReason(daySky(iso).transit)) flagged++;
    }
    expect(flagged).toBeGreaterThan(0);
  });
});
