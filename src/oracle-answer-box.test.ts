import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const STYLE = src("style.css");
const DESKTOP = src("styles/desktop.css");

/** Slice a rule block: from the needle through its closing brace. */
function block(haystack: string, needle: string, from = 0): string {
  const at = haystack.indexOf(needle, from);
  expect(at).toBeGreaterThanOrEqual(0);
  const end = haystack.indexOf("}", at);
  expect(end).toBeGreaterThan(at);
  return haystack.slice(at, end);
}

const SPEECH_SEL =
  '#view:has(#oracle-select) > .brassmaster-panel > .brassmaster-speech {';
const PANEL_SEL = 'section[aria-label="The Brassmaster"] {';

describe("oracle answer box expansion", () => {
  it("desktop: the speech box grows (auto height, no internal scroll)", () => {
    const rule = block(DESKTOP, SPEECH_SEL);
    expect(rule).toContain("overflow-y: visible");
    expect(rule).toContain("flex-shrink: 0");
    expect(rule).not.toContain("overflow-y: auto");
    expect(rule).not.toContain("scrollbar-width");
    expect(rule).not.toContain("max-height");
  });

  it("desktop: the shared stage holds the right column with no viewport cap", () => {
    const sharedAt = DESKTOP.indexOf(PANEL_SEL);
    expect(sharedAt).toBeGreaterThanOrEqual(0);
    // The Board/Crystal/Brassmaster stage holds the right column
    // beside the picker and question, with no viewport cap: the
    // page scrolls naturally.
    const shared = block(DESKTOP, PANEL_SEL, sharedAt);
    expect(shared).toContain("grid-column: 2;");
    expect(shared).not.toContain("position: sticky");
    expect(shared).not.toContain("max-height");
    // No Brassmaster-only override remains: nothing left to uncap.
    expect(
      DESKTOP.indexOf(PANEL_SEL, sharedAt + PANEL_SEL.length),
    ).toBe(-1);
  });

  it("mobile base: the speech box has no height cap or scroller", () => {
    const rule = block(STYLE, ".brassmaster-speech {");
    expect(rule).not.toContain("overflow");
    expect(rule).not.toContain("max-height");
    expect(rule).not.toMatch(/^\s*height:/m);
  });

  it("keeps the box styling (only sizing/overflow changed)", () => {
    const base = block(STYLE, ".brassmaster-speech {");
    expect(base).toContain("font-size: 17px");
    expect(base).toContain("line-height: 1.55");
    const desk = block(DESKTOP, SPEECH_SEL);
    expect(desk).toContain("max-width: 62ch");
    expect(desk).toContain("min-height: 2.2em");
  });
});
