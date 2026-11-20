import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { getTheme, setTheme, THEMES } from "./theme";

function stubStorage(initial: Record<string, string> = {}): void {
  const data = new Map(Object.entries(initial));
  const stub = {
    getItem: (k: string): string | null => data.get(k) ?? null,
    setItem: (k: string, v: string): void => {
      data.set(k, v);
    },
    removeItem: (k: string): void => {
      data.delete(k);
    },
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: stub,
    writable: true,
    configurable: true,
  });
}

afterEach(() => {
  // Back to the bare-node state: no localStorage at all.
  Reflect.deleteProperty(globalThis, "localStorage");
});

const THEMES_CSS = readFileSync(
  fileURLToPath(new URL("./styles/themes.css", import.meta.url)),
  "utf8",
);

describe("booth style picker", () => {
  it("lists the three styles, Brassworks first", () => {
    expect(THEMES.map((t) => t.id)).toEqual([
      "brassworks",
      "witchy",
      "classic",
    ]);
    expect(THEMES.map((t) => t.name)).toEqual([
      "Brassworks",
      "Witchy",
      "Classic",
    ]);
  });

  it("defaults to the Brassworks grimoire theme", () => {
    expect(getTheme()).toBe("brassworks");
  });

  it("falls back to Brassworks on an unknown stored value", () => {
    stubStorage({ "brass-booth-theme": "neon" });
    expect(getTheme()).toBe("brassworks");
  });

  it("persists the style choice like the deck picker", () => {
    stubStorage();
    setTheme("witchy");
    expect(getTheme()).toBe("witchy");
    setTheme("classic");
    expect(getTheme()).toBe("classic");
    setTheme("brassworks");
    expect(getTheme()).toBe("brassworks");
  });

  it("themes the root for witchy and classic only", () => {
    expect(THEMES_CSS).toContain('html[data-theme="witchy"]');
    expect(THEMES_CSS).toContain('html[data-theme="classic"]');
    // Brassworks is the unmodified grimoire default: no overrides.
    expect(THEMES_CSS).not.toContain('data-theme="brassworks"');
  });

  it("paints witchy green with gold font", () => {
    const witchy = THEMES_CSS.split('html[data-theme="classic"] {')[0];
    expect(witchy).toContain("--bg-obsidian: #05130c");
    expect(witchy).toContain("--bg-tarnished-plate: #0f2c1c");
    expect(witchy).toContain("--ink-parchment: #f0d98c");
    expect(witchy).not.toMatch(/violet/i);
    expect(THEMES.find((t) => t.id === "witchy")!.blurb).toMatch(/green/i);
  });

  it("recolors without touching sizes or layout", () => {
    expect(THEMES_CSS).not.toMatch(/font-size\s*:/);
    expect(THEMES_CSS).not.toMatch(/margin\s*:/);
    expect(THEMES_CSS).not.toMatch(/padding\s*:/);
    expect(THEMES_CSS).not.toMatch(/display\s*:/);
  });
});
