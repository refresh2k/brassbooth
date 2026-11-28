import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const DESKTOP = src("styles/desktop.css");

/** Slice a rule block: from the needle through its closing brace. */
function block(haystack: string, needle: string): string {
  const at = haystack.indexOf(needle);
  expect(at).toBeGreaterThanOrEqual(0);
  const end = haystack.indexOf("}", at);
  expect(end).toBeGreaterThan(at);
  return haystack.slice(at, end);
}

const DETAIL_SEL = "#view:has(#cal-grid) > #cal-detail {";
const DETAIL_BAR_SEL = "#view:has(#cal-grid) > #cal-detail::-webkit-scrollbar {";

describe("calendar day column scrollbar", () => {
  it("desktop: the day column scrolls with its scrollbar hidden", () => {
    const rule = block(DESKTOP, DETAIL_SEL);
    expect(rule).toContain("overflow-y: auto");
    expect(rule).toContain("scrollbar-width: none");
    expect(rule).toContain("-ms-overflow-style: none");
    expect(rule).not.toContain("scrollbar-width: thin");
  });

  it("desktop: the webkit scrollbar stays out of sight", () => {
    const rule = block(DESKTOP, DETAIL_BAR_SEL);
    expect(rule).toContain("display: none");
  });
});
