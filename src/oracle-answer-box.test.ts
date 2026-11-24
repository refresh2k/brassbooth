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

  it("desktop: the Brassmaster panel is uncapped, after the shared cap", () => {
    const sharedAt = DESKTOP.indexOf(PANEL_SEL);
    expect(sharedAt).toBeGreaterThanOrEqual(0);
    // The shared Board/Crystal/Brassmaster rule keeps its viewport
    // cap (the other oracles are unchanged).
    expect(block(DESKTOP, PANEL_SEL, sharedAt)).toContain(
      "max-height: calc(100vh",
    );
    // The Brassmaster-only override sits later in source so it wins
    // at equal specificity.
    const overrideAt = DESKTOP.indexOf(PANEL_SEL, sharedAt + PANEL_SEL.length);
    expect(overrideAt).toBeGreaterThan(sharedAt);
    expect(block(DESKTOP, PANEL_SEL, overrideAt)).toContain("max-height: none");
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
