import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const MODERN = src("styles/modern.css");

function tarotReadingRule(): string {
  const m = MODERN.match(/#tarot-reading\s+\.reading\s*\{[^}]*\}/);
  expect(m, "#tarot-reading .reading rule exists in modern.css").not.toBeNull();
  return m![0];
}

function tarotReadingHeadingRule(): string {
  const m = MODERN.match(/#tarot-reading\s+h2\s*\{[^}]*\}/);
  expect(m, "#tarot-reading h2 rule exists in modern.css").not.toBeNull();
  return m![0];
}

describe("tarot reading alignment", () => {
  it("left-aligns the reading lines inside the block", () => {
    expect(tarotReadingRule()).toMatch(/text-align\s*:\s*left/);
    expect(tarotReadingRule()).not.toMatch(/text-align\s*:\s*center/);
  });

  it("centers the capped block inside the panel (desktop max-width: 72ch)", () => {
    // Without margin-inline:auto the 72ch block hugs the panel's left edge.
    expect(tarotReadingRule()).toMatch(/margin-inline\s*:\s*auto/);
  });

  it("centers the Reading heading with its badge", () => {
    // Panel h2s are flex containers: justify-content does the
    // centering (text-align alone leaves flex items left-aligned).
    expect(tarotReadingHeadingRule()).toMatch(/justify-content\s*:\s*center/);
    expect(tarotReadingHeadingRule()).toMatch(/text-align\s*:\s*center/);
  });
});
