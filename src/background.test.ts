/**
 * Page backdrop: the generated booth image (brass gears, moons, stars,
 * crystals, herbs) ships in public/ and the stylesheet layers it behind
 * the app background, framing the panels — same treatment as
 * Plaque & Torch's map backdrop. The light Classic theme gets a heavy
 * parchment veil instead so dark-on-parchment text stays readable.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

describe("page backdrop", () => {
  it("ships the booth backdrop image", () => {
    const p = join(root, "public", "booth-backdrop.jpg");
    expect(existsSync(p)).toBe(true);
    expect(statSync(p).size).toBeGreaterThan(10_000);
    expect(readFileSync(p).subarray(0, 3)).toEqual(JPEG_MAGIC);
  });

  it("layers the backdrop behind the body background", () => {
    const css = readFileSync(join(root, "src", "style.css"), "utf8");
    expect(css).toContain("/booth-backdrop.jpg");
    expect(css).toContain("background-attachment: fixed");
  });

  it("keeps the veil light enough to see the backdrop", () => {
    const css = readFileSync(join(root, "src", "style.css"), "utf8");
    const veil = css.match(
      /linear-gradient\(rgba\(10,\s*14,\s*26,\s*([\d.]+)\),\s*rgba\(10,\s*14,\s*26,\s*([\d.]+)\)\)/,
    );
    expect(veil).not.toBeNull();
    for (const alpha of [Number(veil![1]), Number(veil![2])]) {
      expect(alpha).toBeLessThanOrEqual(0.6);
    }
  });

  it("keeps the light Classic theme readable under a parchment veil", () => {
    const css = readFileSync(join(root, "src", "styles", "themes.css"), "utf8");
    expect(css).toContain('html[data-theme="classic"] body');
    const veil = css.match(
      /linear-gradient\(rgba\(239,\s*228,\s*205,\s*([\d.]+)\),\s*rgba\(239,\s*228,\s*205,\s*([\d.]+)\)\)/,
    );
    expect(veil).not.toBeNull();
    for (const alpha of [Number(veil![1]), Number(veil![2])]) {
      expect(alpha).toBeGreaterThanOrEqual(0.85);
    }
    expect(css).toContain("/booth-backdrop.jpg");
  });
});
