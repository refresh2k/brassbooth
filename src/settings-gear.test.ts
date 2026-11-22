import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const MAIN = src("main.ts");
const STYLE = src("style.css");

function navMarkup(): string {
  const nav = MAIN.match(/<nav class="topnav"[\s\S]*?<\/nav>/)?.[0] ?? "";
  expect(nav).not.toBe("");
  return nav;
}

describe("Settings gear (desktop)", () => {
  it("adds a gear anchor to #/settings at the bar's right end", () => {
    const nav = navMarkup();
    expect(nav).toContain('id="settings-gear"');
    expect(nav).toContain('class="nav-gear"');
    expect(nav).toContain('href="#/settings"');
    expect(nav).toContain('aria-label="Settings"');
    expect(nav).toContain("⚙");
    // After the tab row, so it sits at the bar's right end.
    const linksEnd = nav.indexOf("</div>");
    const gear = nav.indexOf('id="settings-gear"');
    expect(gear).toBeGreaterThan(linksEnd);
  });

  it("carries data-route=settings so current-route marking lights it up", () => {
    const nav = navMarkup();
    const gear = nav.match(/<a [^>]*id="settings-gear"[^>]*>/)?.[0] ?? "";
    expect(gear).toContain('data-route="settings"');
    // The generic marker covers every [data-route], gear included.
    expect(MAIN).toContain('querySelectorAll<HTMLAnchorElement>("[data-route]")');
  });

  it("keeps the Settings text link in the hamburger menu markup", () => {
    const nav = navMarkup();
    expect(nav).toContain('<a href="#/settings" data-route="settings">Settings</a>');
  });

  it("styles the gear as a brass-bar medallion with focus + current states", () => {
    expect(STYLE).toContain(".topnav .nav-gear");
    expect(STYLE).toContain(".topnav .nav-gear:focus-visible");
    expect(STYLE).toContain('.topnav .nav-gear[aria-current="page"]');
  });
});

describe("Settings gear breakpoint rules", () => {
  it("hides the Settings text tab above 720px (desktop default)", () => {
    const desktop = STYLE.split("@media (max-width: 720px)")[0];
    const rule = desktop.match(
      /\.topnav \.nav-links a\[data-route="settings"\]\s*\{[^}]*\}/,
    )?.[0];
    expect(rule).toContain("display: none");
  });

  it("shows the gear above 720px (desktop default)", () => {
    const desktop = STYLE.split("@media (max-width: 720px)")[0];
    const rule = desktop.match(/\.topnav \.nav-gear\s*\{[^}]*\}/)?.[0];
    expect(rule).not.toContain("display: none");
    // Pinned to the bar's top-right, out of the tab flow.
    expect(rule).toContain("position: absolute");
  });

  it("at <=720px hides the gear and restores the text link", () => {
    const mobileBlocks = STYLE.split('@media (max-width: 720px)').slice(1);
    expect(mobileBlocks.length).toBeGreaterThan(0);
    const mobile = mobileBlocks.join("\n");
    const gearRule = mobile.match(/\.topnav \.nav-gear\s*\{[^}]*\}/)?.[0];
    expect(gearRule).toContain("display: none");
    const textRule = mobile.match(
      /\.topnav \.nav-links a\[data-route="settings"\]\s*\{[^}]*\}/,
    )?.[0];
    expect(textRule).toBeDefined();
    expect(textRule).not.toContain("display: none");
  });
});
