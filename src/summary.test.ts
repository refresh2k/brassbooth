import { describe, expect, it } from "vitest";
import {
  buildSummaryInput,
  countWords,
  findLeaks,
  SUMMARY_PROMPT,
} from "./summary";
import type { BirthData } from "./store";

const BIRTH: BirthData = {
  dateISO: "1990-06-15",
  timeHHMM: "12:00",
  utcISO: "1990-06-15T17:00:00.000Z",
  offsetHours: -5,
  latitude: 30.3115,
  longitude: -92.0385,
  placeLabel: "Carencro, Louisiana",
};

describe("summary prompt", () => {
  it("keeps the brief's shape and scrub rules", () => {
    expect(SUMMARY_PROMPT).toContain("exactly 3-4 bullet points");
    expect(SUMMARY_PROMPT).toContain(
      "Do NOT include dates, names, or locations",
    );
  });

  it("never refuses and never solicits birth data", () => {
    expect(SUMMARY_PROMPT).toContain("never refuse");
    expect(SUMMARY_PROMPT).toContain("never ask for more data");
    expect(SUMMARY_PROMPT).toContain("Never ask for birth dates");
    expect(SUMMARY_PROMPT).not.toContain("astrological profiler");
  });

  it("assembles capped input with diary moods", () => {
    const input = buildSummaryInput(["I feel stretched thin."], [
      { dateISO: "2026-11-10", text: "Long day.", mood: "Low", updatedAt: 1 },
    ]);
    expect(input).toContain("stretched thin");
    expect(input).toContain("[Low] Long day.");
    expect(input.endsWith(SUMMARY_PROMPT)).toBe(true);
    const big = buildSummaryInput(["x".repeat(5000)], []);
    expect(big.length).toBeLessThan(5000);
  });
});

describe("findLeaks", () => {
  it("flags years, times, months, and place tokens", () => {
    const leaks = findLeaks(
      "Born in 1990 at 12:00, June was hard in Carencro.",
      BIRTH,
    );
    expect(leaks).toContain("1990");
    expect(leaks).toContain("12:00");
    expect(leaks).toContain("june");
    expect(leaks).toContain("carencro");
  });

  it("flags the full birth date and state names", () => {
    const leaks = findLeaks("Since 1990-06-15, Louisiana weighs on me.", BIRTH);
    expect(leaks).toContain("1990-06-15");
    expect(leaks).toContain("louisiana");
  });

  it("passes a clean summary", () => {
    const leaks = findLeaks(
      "- Navigating work strain with steady resolve.\n" +
        "- Close bonds need attention.\n" +
        "- Seeking calmer mornings and clearer priorities.",
      BIRTH,
    );
    expect(leaks).toEqual([]);
  });

  it("works without birth data", () => {
    expect(findLeaks("Born in 1990.", null)).toContain("1990");
  });
});

describe("countWords", () => {
  it("counts words", () => {
    expect(countWords("  one two\nthree ")).toBe(3);
  });
});
