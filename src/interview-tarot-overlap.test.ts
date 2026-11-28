import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const STYLE = src("style.css");

/**
 * Pick-your-fate overlap (Nov 2026): phone spread columns run ~104px
 * wide, but the panel's 15px paragraph size (modern.css `.panel p`
 * outranks `.reversed-tag`) stretched the REVERSED pill's min-content
 * to ~121px, spilling past its own cell into the neighboring column —
 * overlapping that column's meaning text whenever the neighbor
 * wrapped taller. The interview pill shrinks to fit its cell.
 */
describe("interview tarot step: Reversed pill stays inside its column", () => {
  it("scopes a phone-only pill rule to the interview spread", () => {
    expect(STYLE).toContain("#ask-spread .reversed-tag");
    // Inside the spread's phone query: the nearest 560px opening above
    // the rule is the spread block (gap marker), with no other query
    // between — desktop keeps the shared pill untouched.
    const ruleAt = STYLE.indexOf("#ask-spread .reversed-tag");
    const phoneOpen = STYLE.lastIndexOf("@media (max-width: 560px)", ruleAt);
    expect(phoneOpen).toBeGreaterThan(-1);
    const head = STYLE.slice(phoneOpen, ruleAt);
    expect(head).toContain("gap: 8px");
    expect(head).not.toContain("@media (prefers-reduced-motion");
    // …and the next query below is the reduced-motion block that
    // immediately follows the spread's phone query.
    const tail = STYLE.slice(ruleAt);
    const nextMedia = tail.indexOf("@media");
    expect(nextMedia).toBeGreaterThan(0);
    expect(tail.slice(nextMedia, nextMedia + 45)).toContain(
      "prefers-reduced-motion",
    );
  });

  it("shrinks the pill to fit a ~104px column", () => {
    const start = STYLE.indexOf("#ask-spread .reversed-tag");
    const rule = STYLE.slice(start, STYLE.indexOf("}", start));
    expect(rule).toMatch(/font-size:\s*10px/);
    expect(rule).toMatch(/letter-spacing:\s*0\.12em/);
    expect(rule).toMatch(/padding:\s*2px 6px/);
  });

  it("contains the pill even under wider fallback fonts", () => {
    const start = STYLE.indexOf("#ask-spread .reversed-tag");
    const rule = STYLE.slice(start, STYLE.indexOf("}", start));
    expect(rule).toMatch(/max-width:\s*100%/);
    expect(rule).toMatch(/overflow-wrap:\s*anywhere/);
  });
});

describe("tarot tab: Reversed pill stays inside its column", () => {
  it("shares the phone-only pill rule with the interview spread", () => {
    // The tarot tab spread (#spread, same 3-column phone layout in
    // a .panel) gets the same shrink treatment as #ask-spread.
    expect(STYLE).toContain("#spread .reversed-tag");
    const ruleAt = STYLE.indexOf("#spread .reversed-tag");
    const phoneOpen = STYLE.lastIndexOf("@media (max-width: 560px)", ruleAt);
    expect(phoneOpen).toBeGreaterThan(-1);
    const head = STYLE.slice(phoneOpen, ruleAt);
    expect(head).toContain("gap: 8px");
  });

  it("shrinks and contains the pill like the interview one", () => {
    const start = STYLE.indexOf("#spread .reversed-tag");
    const rule = STYLE.slice(start, STYLE.indexOf("}", start));
    expect(rule).toMatch(/font-size:\s*10px/);
    expect(rule).toMatch(/letter-spacing:\s*0\.12em/);
    expect(rule).toMatch(/padding:\s*2px 6px/);
    expect(rule).toMatch(/max-width:\s*100%/);
    expect(rule).toMatch(/overflow-wrap:\s*anywhere/);
  });
});
