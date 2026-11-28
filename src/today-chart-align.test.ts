import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const MODERN = src("styles/modern.css");

function readingRule(panel: string): string {
  const m = MODERN.match(new RegExp(`#${panel}\\s+\\.reading\\s*\\{[^}]*\\}`));
  expect(m, `#${panel} .reading rule exists in modern.css`).not.toBeNull();
  return m![0];
}

function headingRule(panel: string): string {
  const m = MODERN.match(new RegExp(`#${panel}\\s+h2\\s*\\{[^}]*\\}`));
  expect(m, `#${panel} h2 rule exists in modern.css`).not.toBeNull();
  return m![0];
}

describe.each(["today-main", "chart-full"])(
  "%s reading alignment (same treatment as tarot)",
  (panel) => {
    it("left-aligns the reading lines inside the block", () => {
      expect(readingRule(panel)).toMatch(/text-align\s*:\s*left/);
      expect(readingRule(panel)).not.toMatch(/text-align\s*:\s*center/);
    });

    it("centers the capped block inside the panel (desktop max-width: 72ch)", () => {
      // Without margin-inline:auto the 72ch block hugs the panel's left edge.
      expect(readingRule(panel)).toMatch(/margin-inline\s*:\s*auto/);
    });

    it("centers the heading with its badge", () => {
      // Panel h2s are flex containers: justify-content does the
      // centering (text-align alone leaves flex items left-aligned).
      expect(headingRule(panel)).toMatch(/justify-content\s*:\s*center/);
      expect(headingRule(panel)).toMatch(/text-align\s*:\s*center/);
    });
  },
);
