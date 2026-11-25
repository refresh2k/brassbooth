import { describe, expect, it } from "vitest";
import {
  buildFullInput,
  buildHouseInput,
  buildPlanetInput,
} from "./chart-view";
import { DECK } from "./deck";
import { computeChart } from "./ephemeris";
import { buildOuijaInput } from "./ouija-view";
import {
  buildSummaryInput,
  reflectionPrompt,
  SUMMARY_PROMPT,
} from "./summary";
import { buildTarotInput } from "./tarot-view";
import { buildHoroscopeInput, computeTransits } from "./transits";
import { NORMAL_VOICE, ROAST_VOICE } from "./voice";

/**
 * James item 9: no mechanical onomatopoeia in the reading/summary
 * prompts. Word boundaries so "reading" never trips the "ding" rule.
 */
const SFX =
  /\b(clank|clanks|whirr+|whir|hiss|hisses|hissing|ding|buzz|buzzes|clang|clangs|vroom|beep|boop|sproing)\b/i;

const GUARD = "no mechanical sound effects";

const CHART = computeChart({
  utc: new Date("1990-06-15T17:00:00Z"),
  latitude: 30.3115,
  longitude: -92.0385,
});
const SKY = computeTransits(new Date("2026-11-12T12:00:00Z"));

function readingPrompts(): Array<[string, string]> {
  return [
    ["horoscope", buildHoroscopeInput("s", SKY, "2026-11-12", ROAST_VOICE)],
    [
      "tarot",
      buildTarotInput("- Steady.", DECK.slice(0, 3), ROAST_VOICE),
    ],
    [
      "planet",
      buildPlanetInput(CHART, CHART.bodies[0], null, ROAST_VOICE),
    ],
    ["house", buildHouseInput(1, 0, [], null, ROAST_VOICE)],
    ["full", buildFullInput(CHART, null, ROAST_VOICE)],
    ["ouija", buildOuijaInput("Should I?", true)],
    ["summary", buildSummaryInput(["I feel stretched thin."], [])],
    ["summary-prompt", SUMMARY_PROMPT],
    ["reflection", reflectionPrompt("- Steady through work strain.")],
    ["normal-voice", NORMAL_VOICE],
    ["roast-voice", ROAST_VOICE],
  ];
}

describe("prompt wording (no mechanical sound effects)", () => {
  it("keeps every reading/summary prompt free of onomatopoeia", () => {
    for (const [name, prompt] of readingPrompts()) {
      expect(prompt, `${name} prompt has mechanical SFX`).not.toMatch(SFX);
      expect(
        prompt,
        `${name} prompt names the dented wheel`,
      ).not.toContain("dented");
    }
  });

  it("says the plain-English rule out loud in every prompt", () => {
    for (const [name, prompt] of readingPrompts()) {
      expect(prompt, `${name} prompt lacks the guard`).toContain(GUARD);
    }
  });

  it("keeps the roast voice and the summary shape", () => {
    expect(ROAST_VOICE).toContain("roast");
    expect(ROAST_VOICE).toContain("comical fortune teller");
    expect(NORMAL_VOICE).toContain("kind and encouraging");
    expect(SUMMARY_PROMPT).toContain("exactly 3-4 bullet points");
    expect(reflectionPrompt("s")).toContain("booth-showman charm");
  });
});
