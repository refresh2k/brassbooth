import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const MAIN = src("main.ts");
const STYLE = src("style.css");
const DESKTOP = src("styles/desktop.css");
const RUNES_VIEW = src("runes-view.ts");
const OUIJA_VIEW = src("ouija-view.ts");
const CRYSTALS_VIEW = src("crystals-view.ts");

describe("Sara round 2: tab order", () => {
  it("follows the playtest menu order, Tarot first and Settings last", () => {
    // Scope to the .nav-links row: the desktop settings gear carries a
    // second data-route="settings" outside it. Setup is no tab: the
    // start screen and Settings link it instead, so Settings stays last.
    const links = MAIN.match(/<div class="nav-links">[\s\S]*?<\/div>/)?.[0] ?? "";
    const routes = [...links.matchAll(/data-route="(\w+)"/g)].map((m) => m[1]);
    expect(routes).toEqual([
      "tarot",
      "runes",
      "ouija",
      "palm",
      "chart",
      "diary",
      "calendar",
      "today",
      "crystals",
      "settings",
    ]);
  });

  it("keeps the mobile More sheet in the same relative order", () => {
    const sheet =
      MAIN.match(/<nav class="mobile-more-sheet"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const routes = [...sheet.matchAll(/data-route="(\w+)"/g)].map((m) => m[1]);
    expect(routes).toEqual([
      "chart",
      "diary",
      "calendar",
      "today",
      "crystals",
      "settings",
    ]);
  });

  it("keeps the mobile dock in the same relative order", () => {
    const dock =
      MAIN.match(/<nav class="mobile-dock"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const routes = [...dock.matchAll(/data-route="(\w+)"/g)].map((m) => m[1]);
    expect(routes).toEqual(["tarot", "runes", "ouija", "palm"]);
  });

  it("reads dock-then-sheet in the full desktop menu order", () => {
    // The whole mobile menu is one sequence in desktop order: the
    // dock holds the first four tabs, the More sheet the rest.
    const links = MAIN.match(/<div class="nav-links">[\s\S]*?<\/div>/)?.[0] ?? "";
    const desktop = [...links.matchAll(/data-route="(\w+)"/g)].map((m) => m[1]);
    const dock =
      MAIN.match(/<nav class="mobile-dock"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const sheet =
      MAIN.match(/<nav class="mobile-more-sheet"[\s\S]*?<\/nav>/)?.[0] ?? "";
    const mobile = [
      ...dock.matchAll(/data-route="(\w+)"/g),
      ...sheet.matchAll(/data-route="(\w+)"/g),
    ].map((m) => m[1]);
    expect(mobile).toEqual(desktop);
  });

  it("applies no desktop-only visual reorder to the menu tabs", () => {
    // Desktop must follow the DOM menu order (Tarot first, per the
    // playtest order above): no flex `order` on any topnav tab rule.
    const tabRules = [
      ...DESKTOP.matchAll(/\.topnav \.nav-links a[^{]*\{[^}]*\}/g),
    ].map((m) => m[0]);
    expect(tabRules.length).toBeGreaterThan(0);
    for (const rule of tabRules)
      expect(rule).not.toMatch(/(^|[\s;{])order\s*:/);
  });
});

describe("Sara round 2: ritual rendering", () => {
  it("renders a ritual section with breathing + mindfulness per entry", () => {
    expect(CRYSTALS_VIEW).toContain("remedy-ritual");
    expect(CRYSTALS_VIEW).toContain("ritual-breath");
    expect(CRYSTALS_VIEW).toContain("ritual-mind");
    expect(CRYSTALS_VIEW).toContain("r.ritual.steps");
    expect(STYLE).toContain(".remedy-ritual");
  });
});

describe("Sara round 2: real photos", () => {
  it("shows the pouch photo instead of the drawn pouch", () => {
    expect(RUNES_VIEW).toContain("/rune-pouch.png");
    expect(RUNES_VIEW).toContain("pouch-photo");
    expect(RUNES_VIEW).not.toContain("<svg");
    expect(STYLE).toContain(".pouch-photo");
    expect(STYLE).toContain(".rune-pouch.shuffling .pouch-photo");
  });

  it("shows the crystal ball photo with the mist overlaid on top", () => {
    expect(OUIJA_VIEW).toContain("/crystal-ball.png");
    expect(OUIJA_VIEW).toContain("crystal-photo");
    // Overlay order: photo first, mist + shine after it.
    const photo = OUIJA_VIEW.indexOf("crystal-photo");
    const mist = OUIJA_VIEW.indexOf("crystal-mist", photo);
    const shine = OUIJA_VIEW.indexOf("crystal-shine", photo);
    expect(photo).toBeGreaterThanOrEqual(0);
    expect(mist).toBeGreaterThan(photo);
    expect(shine).toBeGreaterThan(photo);
    expect(STYLE).toContain(".crystal-photo");
    expect(STYLE).toContain(".crystal-stage");
  });
});
