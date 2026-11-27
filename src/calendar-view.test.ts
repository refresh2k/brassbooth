import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const VIEW = src("calendar-view.ts");

describe("calendar defaults to today", () => {
  it("shows today's detail on mount instead of the empty placeholder", () => {
    // The desktop empty plate ("Choose a day to read its sky") only
    // renders while #cal-detail stays hidden — mounting must select
    // today so the right column has content immediately.
    expect(VIEW).toContain("showDay(todayLocalISO()");
    const mount = VIEW.slice(VIEW.indexOf("computeMonth();\n  renderGrid();"));
    expect(mount.indexOf("showDay(todayLocalISO()")).toBeGreaterThan(-1);
  });

  it("does not scroll on the initial today select", () => {
    // Tapping a day scrolls it into view; the automatic mount-time
    // select must not move the page.
    expect(VIEW).toContain("{ scroll: false }");
  });

  it("refreshes the shown day when diary and readings arrive", () => {
    // Diary and readings load async after mount; the already-shown
    // today detail must pick them up.
    expect(VIEW).toContain("selectedISO");
    expect(VIEW).toContain("if (selectedISO");
  });
});
