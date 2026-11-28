import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const DESKTOP = src("styles/desktop.css");

function oracleRule(selector: string): string {
  const m = DESKTOP.match(
    new RegExp(
      `#view:has\\(#oracle-select\\)\\s+${selector}\\s*\\{[^}]*\\}`,
    ),
  );
  expect(
    m,
    `#view:has(#oracle-select) ${selector} rule exists in desktop.css`,
  ).not.toBeNull();
  return m![0];
}

describe("oracle board fit on desktop", () => {
  it("shares each letter row across the stage column (no fixed cell widths)", () => {
    // The desktop stage column is half the grid (~510px at 1534
    // wide): 13 cells at the 1.35em mobile minimum plus wide gaps
    // need ~695px, so the centered row spilled past both board
    // edges and the board's overflow:hidden clipped A/B and L/M.
    const rule = oracleRule("\\.ouija-cell");
    expect(rule).toMatch(/flex\s*:\s*1\s+1\s+0/);
    expect(rule).toMatch(/min-width\s*:\s*0/);
  });

  it("keeps the desktop letter size", () => {
    expect(oracleRule("\\.ouija-cell")).toMatch(/font-size\s*:\s*30px/);
  });

  it("leaves the mobile board rules untouched", () => {
    // Mobile keeps content-sized cells: the base rule still carries
    // the 1.35em minimum, and no desktop flex leaks below 1024px.
    const base = src("style.css").match(/\.ouija-cell\s*\{[^}]*\}/);
    expect(base, ".ouija-cell base rule exists in style.css").not.toBeNull();
    expect(base![0]).toMatch(/min-width\s*:\s*1\.35em/);
    expect(base![0]).not.toMatch(/flex\s*:/);
  });
});
