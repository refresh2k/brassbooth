import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildCabinetSituationInput,
  CABINET_SITUATION_PROMPT,
  fallbackCabinetSituation,
  hasCabinetHistory,
  sanitizeCabinetSituation,
  type CabinetHistory,
} from "./cabinet-situation";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const VIEW = src("crystals-view.ts");

const SLEEPY: CabinetHistory = {
  readings: [
    {
      title: "Horoscope 2026-11-27",
      text: "A restless night awaits — your racing thoughts refuse to settle and sleep will not come easily.",
    },
  ],
  diary: [],
  summaryText: null,
};

const EMPTY: CabinetHistory = { readings: [], diary: [], summaryText: null };

describe("cabinet situation prompt", () => {
  it("asks for one short phrase and nothing else", () => {
    expect(CABINET_SITUATION_PROMPT).toContain("ONE");
    expect(CABINET_SITUATION_PROMPT).toMatch(/short|2-5 words/i);
    expect(CABINET_SITUATION_PROMPT).toContain("ONLY");
  });
});

describe("cabinet situation input", () => {
  it("carries reading titles, diary moods, and the summary", () => {
    const input = buildCabinetSituationInput({
      readings: [{ title: "Horoscope 2026-11-27", text: "rough skies ahead" }],
      diary: [{ mood: "Anxious", text: "a hard day at work" }],
      summaryText: "guarded mood, keeping things light",
    });
    expect(input).toContain("Horoscope 2026-11-27");
    expect(input).toContain("rough skies ahead");
    expect(input).toContain("Anxious");
    expect(input).toContain("a hard day at work");
    expect(input).toContain("guarded mood, keeping things light");
    expect(input).toContain(CABINET_SITUATION_PROMPT);
  });

  it("caps runaway history so the prompt stays small", () => {
    const input = buildCabinetSituationInput({
      readings: [{ title: "r", text: "x".repeat(5000) }],
      diary: [{ mood: "m", text: "y".repeat(5000) }],
      summaryText: "z".repeat(5000),
    });
    expect(input.length).toBeLessThan(3000);
    expect(input).toContain(CABINET_SITUATION_PROMPT);
  });
});

describe("cabinet situation sanitizer", () => {
  it("trims quotes, newlines, and casing to a bare phrase", () => {
    expect(sanitizeCabinetSituation('  "Restless Sleep"\n')).toBe("restless sleep");
    expect(sanitizeCabinetSituation("**sensitive phone call.**")).toBe(
      "sensitive phone call",
    );
  });

  it("keeps only the first line and caps the length", () => {
    expect(sanitizeCabinetSituation("low energy\nBecause reasons")).toBe("low energy");
    expect(sanitizeCabinetSituation("word ".repeat(30)).split(" ")).toHaveLength(6);
    expect(sanitizeCabinetSituation("   ")).toBe("");
  });
});

describe("cabinet situation fallback", () => {
  it("sets the situation from the reading's own words", () => {
    // Racing thoughts + no sleep → amethyst's headline situation.
    expect(fallbackCabinetSituation(SLEEPY)).toBe("restless sleep");
  });

  it("reads diary moods too", () => {
    expect(
      fallbackCabinetSituation({
        readings: [],
        diary: [{ mood: "Anxious", text: "cannot stop worrying tonight" }],
        summaryText: null,
      }),
    ).toBe("restless sleep");
  });

  it("stays empty with no logged data, so the default stands", () => {
    expect(fallbackCabinetSituation(EMPTY)).toBe("");
    expect(hasCabinetHistory(EMPTY)).toBe(false);
    expect(hasCabinetHistory(SLEEPY)).toBe(true);
    expect(
      hasCabinetHistory({ readings: [], diary: [], summaryText: "something" }),
    ).toBe(true);
  });
});

describe("cabinet view: local-AI situation", () => {
  it("offers a set-from-history button with a status note", () => {
    expect(VIEW).toContain('id="ch-from-history"');
    expect(VIEW).toContain("Set from my recent readings");
    expect(VIEW).toContain('id="ch-ai-note"');
  });

  it("gathers previous logged data on-device only", () => {
    expect(VIEW).toContain("listRecentReadings");
    expect(VIEW).toContain("getDiaryEntries");
    expect(VIEW).toContain("getSummary");
    // Strict on-device call — diary text must never reach the cloud.
    expect(VIEW).toContain("askNanoStrict(");
    expect(VIEW).not.toMatch(/\baskNano\(/);
    expect(VIEW).not.toContain("cloudGenerate");
  });

  it("falls back to the keyword helper when Nano is missing", () => {
    expect(VIEW).toContain("fallbackCabinetSituation(");
    expect(VIEW).toContain("sanitizeCabinetSituation(");
    expect(VIEW).toContain("buildCabinetSituationInput(");
  });

  it("auto-fills on open but never clobbers typed words", () => {
    expect(VIEW).toContain("void inferSituation(true)");
    // Manual re-run from the button.
    expect(VIEW).toContain("inferSituation(false)");
    // Guard: an edited box is left alone.
    expect(VIEW).toContain("search.value !== autoSituation");
  });
});
