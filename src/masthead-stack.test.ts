import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const DESKTOP = src("styles/desktop.css");
const MODERN = src("styles/modern.css");

/** Body of the first `{ ... }` rule starting at `at`. */
function ruleBody(css: string, at: number): string {
  return css.slice(at, css.indexOf("}", at));
}

describe("desktop masthead: one stacked column in every style", () => {
  it("stacks the slim masthead instead of splitting it", () => {
    const at = DESKTOP.indexOf(
      "#view:not(:has(> .brass-stage)) > .masthead.slim {",
    );
    expect(at).toBeGreaterThan(-1);
    const body = ruleBody(DESKTOP, at);
    // Pill, title, and lede in one centered column — never title
    // left and lede right across the plate.
    expect(body).toContain("display: block");
    expect(body).toContain("text-align: center");
    expect(body).not.toContain("grid-template-columns");
  });

  it("keeps no split-grid leftovers for the masthead", () => {
    expect(DESKTOP).not.toContain("split composition");
    expect(DESKTOP).not.toContain(
      "grid-template-columns: minmax(0, 1.2fr)",
    );
    // The old right-column divider that shoved every lede, badge
    // row, and toggle beside the title.
    expect(DESKTOP).not.toContain(
      ".masthead.slim > :not(.eyebrow):not(h1)",
    );
  });

  it("rides the lede below the title, centered", () => {
    const at = DESKTOP.indexOf(
      "#view:not(:has(> .brass-stage)) > .masthead.slim > .lede {",
    );
    expect(at).toBeGreaterThan(-1);
    const body = ruleBody(DESKTOP, at);
    expect(body).toContain("margin: 16px auto 0");
    expect(body).toContain("max-width: 62ch");
    expect(body).not.toContain("grid-row");
  });

  it("keeps the modern info strip stacked under the title", () => {
    const at = MODERN.indexOf("> .masthead.slim > .lede {");
    expect(at).toBeGreaterThan(-1);
    const body = ruleBody(MODERN, at);
    // The strip box stays; the split-only placement goes.
    expect(body).toContain("border-radius: 12px");
    expect(body).toContain("text-align: center");
    expect(body).not.toContain("align-self");
    expect(MODERN).not.toContain(
      ".masthead.slim > :not(.eyebrow):not(h1)",
    );
  });
});
