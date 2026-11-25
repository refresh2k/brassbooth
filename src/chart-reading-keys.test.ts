import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildFullInput,
  buildHouseInput,
  buildPlanetInput,
  CHART_FULL_LEAF,
  CHART_GROUNDING,
  CHART_NO_BARKER,
  chartKeyFor,
  chartReadingKey,
  findChartReading,
} from "./chart-view";
import { DECK } from "./deck";
import { computeChart } from "./ephemeris";
import { buildOuijaInput } from "./ouija-view";
import type { Reading } from "./readings";
import type { BirthData } from "./store";
import { buildTarotInput } from "./tarot-view";
import { buildHoroscopeInput, computeTransits } from "./transits";
import { NORMAL_VOICE } from "./voice";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const CHART_VIEW = src("chart-view.ts");
const SETTINGS_VIEW = src("settings-view.ts");
const STORE = src("store.ts");

// The evidence's two onboarding states: same date and place,
// different birth times (both legacy-shaped: no chartEpoch).
const BIRTH_1500: BirthData = {
  dateISO: "1990-06-15",
  timeHHMM: "15:00",
  utcISO: "1990-06-15T20:00:00.000Z",
  offsetHours: -5,
  latitude: 30.2241,
  longitude: -92.0198,
  placeLabel: "Lafayette, Louisiana",
};

const BIRTH_1704: BirthData = {
  ...BIRTH_1500,
  timeHHMM: "17:04",
  utcISO: "1990-06-15T22:04:00.000Z",
};

// Same birth data re-onboarded twice: each save mints a fresh epoch.
const BIRTH_EPOCH_A: BirthData = { ...BIRTH_1704, chartEpoch: "epoch-aaa" };
const BIRTH_EPOCH_B: BirthData = { ...BIRTH_1704, chartEpoch: "epoch-bbb" };

function savedReading(key: string): Reading {
  return {
    id: "r1",
    type: "chart-full",
    title: "Full chart reading",
    text: "Step right up, my wonderful friend…",
    model: "m",
    inferenceSource: "in-cloud",
    meta: key === "" ? {} : { key },
    createdAtMillis: 1,
  };
}

describe("chart reading lookup scope", () => {
  it("a changed birth time yields a different reading lookup", () => {
    expect(chartKeyFor(BIRTH_1500)).not.toBe(chartKeyFor(BIRTH_1704));
    expect(chartReadingKey(BIRTH_1500, "sun")).not.toBe(
      chartReadingKey(BIRTH_1704, "sun"),
    );
    expect(chartReadingKey(BIRTH_1500, CHART_FULL_LEAF)).not.toBe(
      chartReadingKey(BIRTH_1704, CHART_FULL_LEAF),
    );
    // The pre-reset full reading does not match the new birth time…
    const stale = savedReading(chartReadingKey(BIRTH_1500, CHART_FULL_LEAF)!);
    expect(findChartReading([stale], BIRTH_1704, CHART_FULL_LEAF)).toBeNull();
    // …but still matches its own chart (same-chart revisits reuse).
    expect(findChartReading([stale], BIRTH_1500, CHART_FULL_LEAF)).toBe(stale);
    // Same for a short interpretation.
    const sun = savedReading(chartReadingKey(BIRTH_1500, "sun")!);
    expect(findChartReading([sun], BIRTH_1704, "sun")).toBeNull();
    expect(findChartReading([sun], BIRTH_1500, "sun")).toBe(sun);
  });

  it("reset clears the re-fetch key so the next chart view regenerates", () => {
    // Post-reset there is no birth record: null birth has no scope
    // and matches nothing, so no stored reading can resurface.
    expect(chartKeyFor(null)).toBeNull();
    expect(chartReadingKey(null, "sun")).toBeNull();
    expect(chartReadingKey(null, CHART_FULL_LEAF)).toBeNull();
    const items = [
      savedReading(chartReadingKey(BIRTH_1500, CHART_FULL_LEAF)!),
      savedReading(chartReadingKey(BIRTH_1500, "sun")!),
    ];
    expect(findChartReading(items, null, CHART_FULL_LEAF)).toBeNull();
    expect(findChartReading(items, null, "sun")).toBeNull();
    // And the reset path clears all local stores (including birth data
    // and the device id scoping saved readings).
    const reset = SETTINGS_VIEW.slice(
      SETTINGS_VIEW.indexOf("export async function resetBoothData"),
    );
    expect(SETTINGS_VIEW).toContain("resetBoothData()");
    expect(reset).toContain("clearAllLocalData()");
    expect(reset).toContain("clearDeviceId()");
    // The chart view looks readings up by that key — it no longer
    // takes the newest doc for the device regardless of chart.
    expect(CHART_VIEW).not.toContain("items[0]");
    expect(CHART_VIEW).toContain(
      "findChartReading(items, birth, CHART_FULL_LEAF)",
    );
    expect(CHART_VIEW).toContain("findChartReading(items, birth, leaf)");
  });

  it("re-onboarding with identical birth data still misses via fresh epoch", () => {
    expect(chartReadingKey(BIRTH_EPOCH_A, CHART_FULL_LEAF)).not.toBe(
      chartReadingKey(BIRTH_EPOCH_B, CHART_FULL_LEAF),
    );
    const first = savedReading(
      chartReadingKey(BIRTH_EPOCH_A, CHART_FULL_LEAF)!,
    );
    expect(findChartReading([first], BIRTH_EPOCH_B, CHART_FULL_LEAF)).toBeNull();
    expect(findChartReading([first], BIRTH_EPOCH_A, CHART_FULL_LEAF)).toBe(
      first,
    );
    // Every birth save mints that fresh epoch.
    expect(STORE).toContain("{ ...data, chartEpoch: newTurnId() }");
  });

  it("legacy bare-key readings never resurface under scoped keys", () => {
    // Pre-scoped planet readings filed under the bare planet id…
    expect(
      findChartReading([savedReading("sun")], BIRTH_1704, "sun"),
    ).toBeNull();
    expect(
      findChartReading([savedReading("sun")], BIRTH_EPOCH_A, "sun"),
    ).toBeNull();
    // …and pre-scoped full readings filed with an empty meta map.
    expect(
      findChartReading([savedReading("")], BIRTH_1704, CHART_FULL_LEAF),
    ).toBeNull();
    expect(
      findChartReading([savedReading("")], BIRTH_EPOCH_A, CHART_FULL_LEAF),
    ).toBeNull();
  });

  it("scoped keys fit the Firestore meta.key limit", () => {
    for (const birth of [BIRTH_1500, BIRTH_1704, BIRTH_EPOCH_A]) {
      for (const leaf of ["sun", "house-8", CHART_FULL_LEAF]) {
        const key = chartReadingKey(birth, leaf)!;
        expect(key.length).toBeLessThanOrEqual(300);
      }
    }
  });
});

describe("chart prompt grounding", () => {
  const chart = computeChart({
    utc: new Date("1990-06-15T22:04:00Z"),
    latitude: 30.2241,
    longitude: -92.0198,
  });

  it("grounds every chart prompt in the computed positions and houses", () => {
    expect(buildFullInput(chart, null, NORMAL_VOICE)).toContain(
      CHART_GROUNDING,
    );
    expect(
      buildPlanetInput(chart, chart.bodies[0], null, NORMAL_VOICE),
    ).toContain(CHART_GROUNDING);
    expect(buildHouseInput(1, 0, [], null, NORMAL_VOICE)).toContain(
      CHART_GROUNDING,
    );
  });

  it("leaves the Today, Tarot, and Oracle prompts untouched", () => {
    const sky = computeTransits(new Date("2026-11-12T12:00:00Z"));
    expect(
      buildHoroscopeInput("s", sky, "2026-11-12", NORMAL_VOICE),
    ).not.toContain(CHART_GROUNDING);
    expect(
      buildTarotInput(null, DECK.slice(0, 3), NORMAL_VOICE),
    ).not.toContain(CHART_GROUNDING);
    expect(buildOuijaInput("Should I?", false)).not.toContain(CHART_GROUNDING);
  });

  it("fresh full readings are built by the no-barker prompt", () => {
    expect(buildFullInput(chart, null, NORMAL_VOICE)).toContain(
      CHART_NO_BARKER,
    );
    // The full-reading generation path uses that builder.
    expect(CHART_VIEW).toContain("const input = buildFullInput(");
  });
});
