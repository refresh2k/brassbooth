import { describe, expect, it } from "vitest";
import { buildHoroscopeInput, computeTransits, transitNote } from "./transits";

describe("transits", () => {
  it("builds a one-line note with moon and tightest aspect", () => {
    const note = transitNote(computeTransits(new Date("2026-11-12T12:00:00Z")));
    expect(note).toMatch(/^Moon in \w+ · [\w ]+ · tightest: /);
  });

  it("builds a horoscope input from summary + sky only", () => {
    const input = buildHoroscopeInput(
      "- Steady through work strain.",
      computeTransits(new Date("2026-11-12T12:00:00Z")),
      "2026-11-12",
      "Voice: test. ",
    );
    expect(input).toContain("Steady through work strain");
    expect(input).toContain("Today's transits");
    expect(input).toContain("Sun:");
    expect(input).toContain("Moon:");
    expect(input).not.toMatch(/1990|Carencro/i);
  });
});
