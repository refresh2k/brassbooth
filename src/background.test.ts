/**
 * Page backdrop: the generated booth image (brass gears, moons, stars,
 * crystals, herbs) ships in public/ and the body rule that wins the
 * cascade layers it behind the app background, framing the panels.
 * main.ts loads modern.css last, so its bare `body` rule is the winner
 * for every theme — pinning the backdrop only in style.css leaves it
 * invisible under the default theme, because grimoire-layer.css and
 * modern.css override the body background-image afterward. Each theme
 * veils the photo via --m-backdrop-veil: light dark veils for
 * Brassworks/Witchy, a heavy parchment veil for Classic.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src");

const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

/** Stylesheets in cascade order, expanding style.css's @import. */
function cascadeOrder(): string[] {
  const main = readFileSync(join(src, "main.ts"), "utf8");
  const order = [...main.matchAll(/import\s+"\.\/(.+\.css)"/g)].map((m) => m[1]);
  // @imports inline at the top of the importing file, so they lose to it.
  const expanded: string[] = [];
  for (const file of order) {
    const css = readFileSync(join(src, file), "utf8");
    for (const m of css.matchAll(/@import\s+"\.\/(.+\.css)"/g)) {
      expanded.push(m[1]);
    }
    expanded.push(file);
  }
  return expanded;
}

/**
 * Bodies of `body { ... }` rules whose selector line ends at `body`
 * (bare `body` plus qualified `html[...] body`), excluding
 * body::before/::after and .x-body / #x-body lookalikes.
 */
function bodyBlocks(css: string): { qualified: boolean; block: string }[] {
  const found: { qualified: boolean; block: string }[] = [];
  for (const m of css.matchAll(/^([^\n{}]*?)(?<![\w-])body\s*\{([^}]*)\}/gm)) {
    const prefix = m[1];
    if (prefix.includes(".") || prefix.includes("#") || prefix.includes(":")) {
      continue;
    }
    found.push({ qualified: prefix.trim().length > 0, block: m[2] });
  }
  return found;
}

/** True when the block resets the background image (killing photo layers). */
function setsBackgroundImage(block: string): boolean {
  return /background-image\s*:|background\s*:/.test(block);
}

describe("page backdrop", () => {
  it("ships the booth backdrop image", () => {
    const p = join(root, "public", "booth-backdrop.jpg");
    expect(existsSync(p)).toBe(true);
    expect(statSync(p).size).toBeGreaterThan(10_000);
    expect(readFileSync(p).subarray(0, 3)).toEqual(JPEG_MAGIC);
  });

  it("layers the backdrop behind the body background", () => {
    const css = readFileSync(join(src, "style.css"), "utf8");
    expect(css).toContain("/booth-backdrop.jpg");
    expect(css).toContain("background-attachment: fixed");
  });

  it("keeps the backdrop in the bare body rule that wins the cascade", () => {
    const order = cascadeOrder();
    expect(order[order.length - 1]).toBe("styles/modern.css");
    const setters = order.filter((file) => {
      const css = readFileSync(join(src, file), "utf8");
      return bodyBlocks(css).some((r) => !r.qualified && setsBackgroundImage(r.block));
    });
    // Sanity: several stylesheets set the body background, so order matters.
    expect(setters.length).toBeGreaterThan(1);
    const winner = setters[setters.length - 1];
    const css = readFileSync(join(src, winner), "utf8");
    const winning = bodyBlocks(css)
      .filter((r) => !r.qualified && setsBackgroundImage(r.block))
      .at(-1)!.block;
    expect(winning).toContain("/booth-backdrop.jpg");
    expect(winning).toContain("background-attachment: fixed");
  });

  it("keeps the backdrop in every theme-scoped body override", () => {
    // Qualified html[...] body rules beat the bare winner by specificity
    // within their theme, so each must carry the photo too.
    for (const file of cascadeOrder()) {
      const css = readFileSync(join(src, file), "utf8");
      for (const r of bodyBlocks(css)) {
        if (r.qualified && setsBackgroundImage(r.block)) {
          expect(`${file}: ${r.block}`).toContain("/booth-backdrop.jpg");
        }
      }
    }
  });

  it("keeps the veil light enough to see the backdrop", () => {
    const css = readFileSync(join(src, "style.css"), "utf8");
    const veil = css.match(
      /linear-gradient\(rgba\(10,\s*14,\s*26,\s*([\d.]+)\),\s*rgba\(10,\s*14,\s*26,\s*([\d.]+)\)\)/,
    );
    expect(veil).not.toBeNull();
    for (const alpha of [Number(veil![1]), Number(veil![2])]) {
      expect(alpha).toBeLessThanOrEqual(0.6);
    }
  });

  it("keeps the winning dark-theme veils light enough to see the backdrop", () => {
    const css = readFileSync(join(src, "styles", "modern.css"), "utf8");
    for (const selector of [":root", 'html[data-theme="witchy"]']) {
      const veil = themeVeil(css, selector);
      expect(veil).not.toBeNull();
      for (const alpha of veil!.alphas) {
        expect(alpha).toBeLessThanOrEqual(0.6);
      }
    }
  });

  it("keeps the light Classic theme readable under a parchment veil", () => {
    const css = readFileSync(join(src, "styles", "modern.css"), "utf8");
    const veil = themeVeil(css, 'html[data-theme="classic"]');
    expect(veil).not.toBeNull();
    for (const channel of veil!.rgb) {
      expect(channel).toBeGreaterThanOrEqual(200);
    }
    for (const alpha of veil!.alphas) {
      expect(alpha).toBeGreaterThanOrEqual(0.85);
    }
  });
});

/** The --m-backdrop-veil gradient declared inside one theme block. */
function themeVeil(
  css: string,
  selector: string,
): { rgb: [number, number, number]; alphas: [number, number] } | null {
  const start = css.indexOf(selector);
  if (start < 0) return null;
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  const block = css.slice(open, close);
  const m = block.match(
    /--m-backdrop-veil:\s*linear-gradient\(rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\),\s*rgba\(\d+,\s*\d+,\s*\d+,\s*([\d.]+)\)\)/,
  );
  if (!m) return null;
  return {
    rgb: [Number(m[1]), Number(m[2]), Number(m[3])],
    alphas: [Number(m[4]), Number(m[5])],
  };
}
