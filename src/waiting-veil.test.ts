import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { veilMarkup } from "./waiting-veil";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const OUIJA_VIEW = src("ouija-view.ts");
const PALM_VIEW = src("palm-view.ts");
const VEIL = src("waiting-veil.ts");
const STYLE = src("style.css");

describe("veilMarkup", () => {
  it("carries the flash, both mists, and the caption", () => {
    const html = veilMarkup("Studying your palm…");
    expect(html).toContain("waiting-veil-flash");
    expect(html).toContain("waiting-veil-mist");
    expect(html).toContain("waiting-veil-mist m2");
    expect(html).toContain("waiting-veil-caption");
    expect(html).toContain("Studying your palm…");
  });

  it("escapes the caption so generated text shows literally", () => {
    const html = veilMarkup('A <b>& "quoted"</b>');
    expect(html).toContain("A &lt;b&gt;&amp; &quot;quoted&quot;&lt;/b&gt;");
    expect(html).not.toContain("<b>");
  });
});

describe("waiting veil wiring", () => {
  it("exports an idempotent show/hide pair mounted in the view root", () => {
    expect(VEIL).toContain("export function showWaitingVeil");
    expect(VEIL).toContain('setAttribute("role", "status")');
    expect(VEIL).toContain("host.append(veil)");
    // Hide twice, remove once.
    expect(VEIL).toContain("let hidden = false");
    expect(VEIL).toContain("veil.remove()");
  });

  it("covers the oracle generation wait in every mode", () => {
    expect(OUIJA_VIEW).toContain('from "./waiting-veil"');
    expect(OUIJA_VIEW).toContain("showWaitingVeil(");
    expect(OUIJA_VIEW).toContain("The Brassmaster considers…");
    expect(OUIJA_VIEW).toContain("The mists gather…");
    expect(OUIJA_VIEW).toContain("Reaching spirits…");
    // The veil lifts when the answer lands AND on every other exit.
    expect(OUIJA_VIEW).toContain("hideVeil();");
  });

  it("covers the palm photo review", () => {
    expect(PALM_VIEW).toContain('from "./waiting-veil"');
    expect(PALM_VIEW).toContain("showWaitingVeil(");
    expect(PALM_VIEW).toContain("Studying your palm…");
    expect(PALM_VIEW).toContain("hideVeil();");
  });
});

describe("waiting veil style", () => {
  it("is a fixed, pointer-transparent, full-screen overlay", () => {
    const veil = STYLE.slice(STYLE.indexOf(".waiting-veil {"));
    expect(veil.slice(0, 200)).toContain("position: fixed");
    expect(veil.slice(0, 200)).toContain("pointer-events: none");
    // Above the sticky nav (z 30-40), below the tarot card focus.
    expect(veil.slice(0, 200)).toContain("z-index: 90");
  });

  it("animates a gentle flash and drifting mists", () => {
    expect(STYLE).toContain("@keyframes veil-flash");
    expect(STYLE).toContain("@keyframes veil-drift");
    // Peaks stay dim — a shimmer, not a strobe.
    const flash = STYLE.slice(
      STYLE.indexOf("@keyframes veil-flash"),
      STYLE.indexOf("@keyframes veil-drift"),
    );
    expect(flash).not.toContain("opacity: 1");
  });

  it("parks both layers still under reduced motion", () => {
    expect(STYLE).toContain(".waiting-veil-flash");
    const guard = STYLE.slice(
      STYLE.indexOf("@media (prefers-reduced-motion: reduce) {", STYLE.indexOf(".waiting-veil {")),
    );
    expect(guard.slice(0, 400)).toContain("animation: none");
  });
});
