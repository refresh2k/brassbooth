import { describe, expect, it } from "vitest";
import {
  buildFullInput,
  buildHouseInput,
  buildPlanetInput,
  CHART_NO_BARKER,
} from "./chart-view";
import { DECK } from "./deck";
import { computeChart } from "./ephemeris";
import { buildOuijaInput, spellable } from "./ouija-view";
import { buildTarotInput } from "./tarot-view";
import { buildHoroscopeInput, computeTransits } from "./transits";
import {
  NORMAL_VOICE,
  OUIJA_EXAMPLES_NORMAL,
  OUIJA_EXAMPLES_ROAST,
  ROAST_VOICE,
  voiceFor,
} from "./voice";

describe("voice modes", () => {
  it("defaults to warm Normal, Roast is explicit", () => {
    expect(voiceFor(false)).toBe(NORMAL_VOICE);
    expect(voiceFor(true)).toBe(ROAST_VOICE);
    expect(NORMAL_VOICE).toContain("No insults");
    expect(NORMAL_VOICE).not.toContain("mild roast");
    expect(ROAST_VOICE).toContain("mild roast");
  });

  it("prefixes the horoscope prompt", () => {
    const t = computeTransits(new Date("2026-11-12T12:00:00Z"));
    expect(buildHoroscopeInput("s", t, "2026-11-12", NORMAL_VOICE).startsWith(NORMAL_VOICE)).toBe(true);
    expect(buildHoroscopeInput("s", t, "2026-11-12", ROAST_VOICE).startsWith(ROAST_VOICE)).toBe(true);
  });

  it("prefixes the tarot prompt", () => {
    const cards = DECK.slice(0, 3);
    const input = buildTarotInput(null, cards, ROAST_VOICE);
    expect(input.startsWith(ROAST_VOICE)).toBe(true);
    expect(input).toContain("The Fool");
  });

  it("prefixes chart prompts", () => {
    const chart = computeChart({
      utc: new Date("1990-06-15T17:00:00Z"),
      latitude: 30.3115,
      longitude: -92.0385,
    });
    const pos = chart.bodies[0];
    expect(buildPlanetInput(chart, pos, null, NORMAL_VOICE).startsWith(NORMAL_VOICE)).toBe(true);
    expect(buildHouseInput(1, 0, [], null, ROAST_VOICE).startsWith(ROAST_VOICE)).toBe(true);
    const full = buildFullInput(chart, null, NORMAL_VOICE);
    expect(full.startsWith(NORMAL_VOICE)).toBe(true);
    expect(full).toContain("Core drives");
  });

  it("keeps chart readings free of the carnival-barker frame", () => {
    const chart = computeChart({
      utc: new Date("1990-06-15T17:00:00Z"),
      latitude: 30.3115,
      longitude: -92.0385,
    });
    // Every chart-page generation (full, planet, house) carries the
    // no-barker instruction in both voice modes.
    for (const voice of [NORMAL_VOICE, ROAST_VOICE]) {
      expect(buildFullInput(chart, null, voice)).toContain(CHART_NO_BARKER);
      expect(buildPlanetInput(chart, chart.bodies[0], null, voice)).toContain(
        CHART_NO_BARKER,
      );
      expect(buildHouseInput(1, 0, [], null, voice)).toContain(CHART_NO_BARKER);
    }
    expect(CHART_NO_BARKER).toContain("step right up");
    expect(CHART_NO_BARKER).toContain("welcome, my friend");
    // The other pages keep their voice exactly as before.
    const t = computeTransits(new Date("2026-11-12T12:00:00Z"));
    expect(
      buildHoroscopeInput("s", t, "2026-11-12", NORMAL_VOICE),
    ).not.toContain(CHART_NO_BARKER);
    expect(
      buildTarotInput(null, DECK.slice(0, 3), NORMAL_VOICE),
    ).not.toContain(CHART_NO_BARKER);
    expect(buildOuijaInput("Should I?", false)).not.toContain(CHART_NO_BARKER);
    expect(NORMAL_VOICE).not.toContain(CHART_NO_BARKER);
    expect(ROAST_VOICE).not.toContain(CHART_NO_BARKER);
  });

  it("prefixes the ouija prompt and keeps the short-answer rule", () => {
    const input = buildOuijaInput("Should I?", true);
    expect(input.startsWith(ROAST_VOICE)).toBe(true);
    expect(input).toContain("14 characters");
    expect(input).toContain("directly answer");
    expect(input).toContain("Never end mid-word");
    expect(buildOuijaInput("Should I?", false).startsWith(NORMAL_VOICE)).toBe(true);
  });

  it("never strands a word fragment on the board", () => {
    expect(spellable("DOUBT YOUR DESIRES")).toBe("DOUBT YOUR");
    expect(spellable("YES QUIT NOW")).toBe("YES QUIT NOW");
    expect(spellable("  yes, quit now!  ")).toBe("YES QUIT NOW");
    expect(spellable("SUPERCALIFRAGILISTIC")).toBe("SUPERCALIFRAGI");
    expect(spellable("")).toBe("");
  });

  it("keeps every ouija example inside the board limits", () => {
    for (const roast of [false, true]) {
      const list = roast ? OUIJA_EXAMPLES_ROAST : OUIJA_EXAMPLES_NORMAL;
      expect(list.length).toBeGreaterThan(0);
      for (const e of list) {
        expect(e.a.length).toBeLessThanOrEqual(14);
        expect(e.a.split(" ").length).toBeLessThanOrEqual(4);
        expect(e.a).toMatch(/^[A-Z ]+$/);
      }
      expect(buildOuijaInput("q?", roast)).toContain(list[0].a);
    }
  });
});
