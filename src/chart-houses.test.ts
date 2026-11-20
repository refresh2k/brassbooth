import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { houseMenuEntries } from "./chart-view";
import { computeChart, SIGNS } from "./ephemeris";

const STYLE = readFileSync(
  fileURLToPath(new URL("./style.css", import.meta.url)),
  "utf8",
);
const LAYER = readFileSync(
  fileURLToPath(new URL("./styles/grimoire-layer.css", import.meta.url)),
  "utf8",
);
const VIEW = readFileSync(
  fileURLToPath(new URL("./chart-view.ts", import.meta.url)),
  "utf8",
);

const CHART = computeChart({
  utc: new Date("1990-06-15T17:00:00Z"),
  latitude: 30.3115,
  longitude: -92.0385,
});

describe("chart houses menu", () => {
  it("lists the 12 Whole Sign houses in order from the Ascendant", () => {
    const entries = houseMenuEntries(CHART);
    expect(entries.map((e) => e.house)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(entries[0].sign).toBe(SIGNS[CHART.ascSignIndex].name);
    expect(entries[11].sign).toBe(
      SIGNS[(CHART.ascSignIndex + 11) % 12].name,
    );
  });

  it("names each house's occupants in plain words", () => {
    const entries = houseMenuEntries(CHART);
    for (const entry of entries) {
      const expected = CHART.bodies
        .filter((b) => b.house === entry.house)
        .map((b) => b.planet.name);
      expect(entry.occupantNames).toEqual(expected);
    }
    // The Sun sits somewhere: its house entry names it.
    const sunHouse = CHART.bodies.find((b) => b.planet.id === "sun")!.house;
    expect(entries[sunHouse - 1].occupantNames).toContain("Sun");
  });

  it("renders the menu above the wheel, not a placements list", () => {
    expect(VIEW).toContain('id="house-menu"');
    expect(VIEW).toContain('id="house-toggle"');
    expect(VIEW).not.toContain('id="placements"');
    expect(VIEW).not.toContain("buildPlacements");
  });

  it("styles the menu in both layers", () => {
    expect(STYLE).toContain(".house-menu");
    expect(STYLE).toContain(".house-menu.hidden");
    expect(STYLE).toContain(".house-name");
    expect(LAYER).toContain(".house-menu button");
    expect(LAYER).toContain(".house-sub");
  });
});
