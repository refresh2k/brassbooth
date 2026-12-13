import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dialMaxYear, indexFromTap, parseDialMoment } from "./stargate";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

describe("birth dial empty default", () => {
  it("neither birth-dial caller passes a pre-filled date", () => {
    for (const name of ["wheel-stage.ts", "interview-view.ts"]) {
      const view = src(name);
      expect(view).not.toContain("year: 1990");
      expect(view).not.toContain("month: 6");
    }
    expect(src("wheel-stage.ts")).toContain("null,");
    expect(src("interview-view.ts")).toContain("mountStargateDial(ask.querySelector(\"#ask-dial\")!, null)");
  });

  it("the empty dial home month (January) gives the day ring 31 days", () => {
    // EMPTY_HOME in stargate.ts is month 1; daysIn(2000, 1) is 31.
    expect(new Date(2000, 1, 0).getDate()).toBe(31);
    expect(src("stargate.ts")).toContain("month: 1, day: 1");
  });
});

describe("dialMaxYear", () => {
  it("caps at the current year, computed not hardcoded", () => {
    expect(dialMaxYear(new Date(2026, 10, 12, 12))).toBe(2026);
    expect(dialMaxYear(new Date(2030, 0, 1, 12))).toBe(2030);
    expect(dialMaxYear()).toBe(new Date().getFullYear());
  });
});

describe("parseDialMoment", () => {
  const MAX = 2026;

  it("parses MM/DD/YYYY HH:MM", () => {
    expect(parseDialMoment("06/15/1990 12:00", MAX)).toEqual({
      year: 1990,
      month: 6,
      day: 15,
      hour: 12,
      minute: 0,
    });
    expect(parseDialMoment("7/4/2000 7:05", MAX)).toEqual({
      year: 2000,
      month: 7,
      day: 4,
      hour: 7,
      minute: 5,
    });
  });

  it("rejects date-only input", () => {
    expect(() => parseDialMoment("06/15/1990", MAX)).toThrow("MM/DD/YYYY HH:MM");
  });

  it("rejects years past the max and before 1900", () => {
    expect(() => parseDialMoment("01/01/2027 12:00", MAX)).toThrow("1900–2026");
    expect(() => parseDialMoment("01/01/2100 12:00", MAX)).toThrow("1900–2026");
    expect(() => parseDialMoment("01/01/1899 12:00", MAX)).toThrow("1900–2026");
  });

  it("rejects impossible calendar dates", () => {
    expect(() => parseDialMoment("13/01/2000 12:00", MAX)).toThrow("Month");
    expect(() => parseDialMoment("02/30/2000 12:00", MAX)).toThrow("has 29 days");
    expect(() => parseDialMoment("02/29/2001 12:00", MAX)).toThrow("has 28 days");
    expect(() => parseDialMoment("not a date", MAX)).toThrow("MM/DD/YYYY HH:MM");
  });

  it("rejects bad times, naming the field", () => {
    expect(() => parseDialMoment("06/15/1990 24:00", MAX)).toThrow("Hour must be between 00 and 23");
    expect(() => parseDialMoment("06/15/1990 12:60", MAX)).toThrow("Minute must be between 00 and 59");
  });

  it("accepts leap day on leap years", () => {
    expect(parseDialMoment("02/29/2000 00:00", MAX)).toEqual({
      year: 2000,
      month: 2,
      day: 29,
      hour: 0,
      minute: 0,
    });
  });
});

describe("indexFromTap", () => {
  it("maps the top marker to the current index", () => {
    // 12 options, rotation -30° (index 1 at top): tap at top (-90°).
    expect(indexFromTap(-90, -30, 12)).toBe(1);
  });

  it("maps taps around the ring", () => {
    // No rotation: index 0 at top, indices run clockwise.
    expect(indexFromTap(-90, 0, 12)).toBe(0);
    expect(indexFromTap(-60, 0, 12)).toBe(1);
    expect(indexFromTap(90, 0, 12)).toBe(6);
  });
});
