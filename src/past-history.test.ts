import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const TODAY = src("today-view.ts");
const DIARY = src("diary-view.ts");

describe("today: past readings stay short, the calendar holds the rest", () => {
  it("renders at most the last three readings", () => {
    expect(TODAY).toContain("items.slice(0, 3)");
    // The read fetches one past the cap, just to know the link is due.
    expect(TODAY).toContain('listReadings("horoscope", 4)');
  });

  it("links overflow to the calendar tab", () => {
    expect(TODAY).toContain('id="history-more"');
    expect(TODAY).toContain('href="#/calendar"');
  });
});

describe("diary: past entries stay short, the calendar holds the rest", () => {
  it("renders at most the last three entries", () => {
    // The read fetches one past the cap, just to know the link is due.
    expect(DIARY).toContain("getDiaryEntries(4)");
    expect(DIARY).toContain("entries.slice(0, 3)");
  });

  it("links overflow to the calendar tab", () => {
    expect(DIARY).toContain('id="diary-more"');
    expect(DIARY).toContain('href="#/calendar"');
  });
});
