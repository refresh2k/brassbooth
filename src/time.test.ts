import { describe, expect, it } from "vitest";
import { calcAgeYears } from "./time";

describe("calcAgeYears", () => {
  it("counts whole years", () => {
    expect(calcAgeYears("1990-06-15", new Date(2026, 10, 12))).toBe(36);
    expect(calcAgeYears("2000-01-01", new Date(2026, 10, 12))).toBe(26);
  });

  it("turns 18 exactly on the birthday", () => {
    expect(calcAgeYears("2008-11-12", new Date(2026, 10, 12))).toBe(18);
    expect(calcAgeYears("2008-11-13", new Date(2026, 10, 12))).toBe(17);
    expect(calcAgeYears("2008-11-11", new Date(2026, 10, 12))).toBe(18);
  });

  it("treats Feb 29 birthdays as Feb 28 in non-leap years", () => {
    expect(calcAgeYears("2008-02-29", new Date(2026, 1, 28))).toBe(18);
    expect(calcAgeYears("2008-02-29", new Date(2026, 1, 27))).toBe(17);
    expect(calcAgeYears("2008-02-29", new Date(2024, 1, 29))).toBe(16);
  });
});
