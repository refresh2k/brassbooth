import { existsSync } from "node:fs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { REMEDIES, remedyById } from "./data/crystals-herbs";
import { remedyImgSrc } from "./remedy-art";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const ART_SRC = src("remedy-art.ts");
const CRYSTALS_SRC = src("crystals-view.ts");
const RUNES_SRC = src("runes-view.ts");
const STYLE = src("style.css");

function remedyPngPath(id: string): string {
  return fileURLToPath(
    new URL(`../public/assets/remedies/${id}.png`, import.meta.url),
  );
}

describe("remedyImgSrc mapping", () => {
  it("maps an id to its public asset URL", () => {
    expect(remedyImgSrc("amethyst")).toBe("/assets/remedies/amethyst.png");
    expect(remedyImgSrc("lemon-balm")).toBe(
      "/assets/remedies/lemon-balm.png",
    );
  });

  it("covers all 20 remedies in the dataset", () => {
    expect(REMEDIES).toHaveLength(20);
    for (const r of REMEDIES) {
      expect(remedyImgSrc(r.id)).toBe(`/assets/remedies/${r.id}.png`);
    }
  });

  it("every remedy id has a specimen PNG on disk", () => {
    for (const r of REMEDIES) {
      expect(existsSync(remedyPngPath(r.id)), `${r.id}.png`).toBe(true);
    }
  });

  it("every rune companion crystal resolves to a remedy with art", () => {
    // Rune draws name companion crystals by id (see runes-view.ts);
    // each must resolve here and have a PNG on disk.
    expect(RUNES_SRC).toContain("remedyById(");
    for (const r of REMEDIES.filter((x) => x.kind === "crystal")) {
      expect(remedyById(r.id)?.id).toBe(r.id);
      expect(existsSync(remedyPngPath(r.id)), `${r.id}.png`).toBe(true);
    }
  });
});

describe("remedyImg missing-file fallback", () => {
  it("self-removes the img on load error — never a broken icon", () => {
    expect(ART_SRC).toContain('addEventListener("error"');
    expect(ART_SRC).toContain("img.remove()");
  });

  it("attaches the error listener before setting src", () => {
    const listenAt = ART_SRC.indexOf('addEventListener("error"');
    const srcAt = ART_SRC.indexOf("img.src =");
    expect(listenAt).toBeGreaterThanOrEqual(0);
    expect(srcAt).toBeGreaterThan(listenAt);
  });

  it("carries alt text and defers loading", () => {
    expect(ART_SRC).toContain("img.alt = alt");
    expect(ART_SRC).toContain('img.loading = "lazy"');
    expect(ART_SRC).toContain('img.decoding = "async"');
  });
});

describe("remedy art wiring in views", () => {
  it("crystals detail prepends the specimen portrait", () => {
    expect(CRYSTALS_SRC).toContain('from "./remedy-art"');
    expect(CRYSTALS_SRC).toContain(
      'remedyImg(r.id, `${r.name} specimen`, "remedy-img")',
    );
  });

  it("rune draw inserts the companion crystal image, glyph untouched", () => {
    expect(RUNES_SRC).toContain('from "./remedy-art"');
    expect(RUNES_SRC).toContain('"rune-crystal-img"');
    expect(RUNES_SRC).toContain(
      "host.append(glyph, name, crystalImg, meaning, use, note)",
    );
  });

  it("styles both portraits as contained, softly grounded images", () => {
    for (const cls of [".remedy-img", ".rune-crystal-img"]) {
      expect(STYLE).toContain(cls);
    }
    expect(STYLE).toContain("object-fit: contain");
    expect(STYLE).toContain("drop-shadow");
  });
});
