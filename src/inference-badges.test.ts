import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const TODAY = src("today-view.ts");
const TAROT = src("tarot-view.ts");
const CHART = src("chart-view.ts");
const OUIJA = src("ouija-view.ts");
const PALM = src("palm-view.ts");
const SUMMARY = src("summary-view.ts");

// Every AI answer carries its inference-source badge (README's
// privacy promise): ON_DEVICE for on-device text, IN_CLOUD for
// cloud text. Each reading site below must render its badge.
describe("inference-source badges on readings", () => {
  it("today's horoscope shows IN_CLOUD", () => {
    expect(TODAY).toContain('id="today-badge"');
    expect(TODAY).toContain("badge--in-cloud");
    expect(TODAY).toContain(">IN_CLOUD<");
  });

  it("tarot readings show IN_CLOUD", () => {
    expect(TAROT).toContain('id="tarot-badge"');
    expect(TAROT).toContain("badge--in-cloud");
    expect(TAROT).toContain(">IN_CLOUD<");
  });

  it("chart interpretations and full readings show IN_CLOUD", () => {
    expect(CHART).toContain('id="interp-badge"');
    expect(CHART).toContain('id="full-badge"');
    expect(CHART).toContain("badge--in-cloud");
    expect(CHART).toContain(">IN_CLOUD<");
  });

  it("oracle answers show ON_DEVICE or IN_CLOUD", () => {
    expect(OUIJA).toContain('id="ouija-badge"');
    expect(OUIJA).toContain("badge--on-device");
    expect(OUIJA).toContain(">ON_DEVICE<");
    expect(OUIJA).toContain("badge--in-cloud");
    expect(OUIJA).toContain(">IN_CLOUD<");
  });

  it("palm fortunes carry a static ON_DEVICE badge", () => {
    expect(PALM).toContain("badge badge--on-device sm");
    expect(PALM).toContain(">ON_DEVICE<");
  });

  it("summary generation shows ON_DEVICE or IN_CLOUD (FALLBACK)", () => {
    expect(SUMMARY).toContain('id="payload-badge"');
    expect(SUMMARY).toContain("badge--on-device");
    expect(SUMMARY).toContain(">ON_DEVICE<");
    expect(SUMMARY).toContain("badge--in-cloud-fallback");
    expect(SUMMARY).toContain(">IN_CLOUD (FALLBACK)<");
  });
});
