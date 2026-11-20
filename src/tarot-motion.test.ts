import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const STYLE = readFileSync(
  fileURLToPath(new URL("./style.css", import.meta.url)),
  "utf8",
);

describe("tarot deal animation styles", () => {
  it("defines fan-in and shuffle keyframes", () => {
    expect(STYLE).toContain("@keyframes tarot-fan-in");
    expect(STYLE).toContain("@keyframes tarot-shuffle");
  });

  it("runs the deal motion on the clockwork ease token", () => {
    expect(STYLE).toContain(".spread.dealing .card-slot");
    expect(STYLE).toContain(".spread.shuffling .card-slot");
    expect(STYLE).toMatch(
      /\.spread\.(dealing|shuffling) \.card-slot \{\s*\n?\s*animation: [^;]*var\(--ease-clockwork\)/,
    );
  });

  it("switches the deal motion off under prefers-reduced-motion", () => {
    const blocks = [
      ...STYLE.matchAll(
        /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g,
      ),
    ].map((m) => m[1]);
    expect(blocks.length, "reduced-motion block missing").toBeGreaterThan(0);
    const tarotBlock = blocks.find((b) =>
      b.includes(".spread.dealing .card-slot"),
    );
    expect(tarotBlock, "tarot reduced-motion block missing").toBeDefined();
    expect(tarotBlock!).toContain(".spread.shuffling .card-slot");
    expect(tarotBlock!).toContain("animation: none");
  });

  it("styles the one-line meaning caption", () => {
    expect(STYLE).toContain(".card-meaning");
  });

  it("styles the crystal orb", () => {
    expect(STYLE).toContain(".crystal-orb");
    expect(STYLE).toContain(".crystal-mist");
    expect(STYLE).toContain("@keyframes crystal-swirl");
  });
});
