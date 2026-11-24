import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const CSS_SRC = src("style.css");
const INTERVIEW_SRC = src("interview-view.ts");

/** All `@media <query>` blocks, brace-matched (CSS has no nesting here). */
function mediaBlocks(source: string, query: string): string[] {
  const blocks: string[] = [];
  let from = 0;
  while (true) {
    const at = source.indexOf(query, from);
    if (at === -1) return blocks;
    const open = source.indexOf("{", at);
    let depth = 0;
    let i = open;
    for (; i < source.length; i++) {
      if (source[i] === "{") depth++;
      else if (source[i] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    blocks.push(source.slice(at, i + 1));
    from = i + 1;
  }
}

/** First flat rule matching `selector {` — the desktop base rules. */
function baseRule(source: string, selector: string): string {
  const at = source.indexOf(`${selector} {`);
  const open = source.indexOf("{", at);
  const close = source.indexOf("}", open);
  return source.slice(at, close + 1);
}

function fnBody(source: string, startMarker: string, endMarker: string): string {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  return source.slice(start, end);
}

const MOBILE_BRASS = mediaBlocks(CSS_SRC, "@media (max-width: 560px)").find((b) =>
  b.includes(".brass-float"),
)!;
const CARD_FOCUS = baseRule(CSS_SRC, ".card-focus");
const CARD_FOCUS_IMG = baseRule(CSS_SRC, ".card-focus img");
const DESKTOP_FLOAT = baseRule(CSS_SRC, ".brass-float");
const DESKTOP_IMG = baseRule(CSS_SRC, ".brass-float img");
const SHOW_FN = fnBody(
  INTERVIEW_SRC,
  "function showBrassmaster",
  "async function kickBatch",
);
const WATCH_FN = fnBody(
  INTERVIEW_SRC,
  "async function watchDropEnd",
  "function dismissDrop",
);

describe("mobile drop goes full-screen like the tarot focus", () => {
  it("has its own phone-breakpoint block for the float", () => {
    expect(MOBILE_BRASS).toBeDefined();
    expect(MOBILE_BRASS).toContain(".brass-float");
  });

  it("pins the float to the viewport, above the thread", () => {
    expect(MOBILE_BRASS).toContain("position: fixed");
    expect(MOBILE_BRASS).toContain("inset: 0");
    // Mirrors the card focus layer exactly: over the sticky nav too.
    expect(CARD_FOCUS).toContain("z-index: 40");
    expect(MOBILE_BRASS).toContain("z-index: 40");
  });

  it("dims the backdrop exactly like the card focus", () => {
    expect(CARD_FOCUS).toContain("rgba(4, 6, 14, 0.86)");
    expect(MOBILE_BRASS).toContain("background: rgba(4, 6, 14, 0.86)");
  });

  it("centers the gif instead of floating it at the panel top", () => {
    expect(MOBILE_BRASS).toContain("display: flex");
    expect(MOBILE_BRASS).toContain("align-items: center");
    expect(MOBILE_BRASS).toContain("justify-content: center");
  });

  it("stays pointer-transparent so typing and scrolling keep working", () => {
    expect(MOBILE_BRASS).toContain("pointer-events: none");
  });
});

describe("mobile drop keeps the drop timing", () => {
  it("keeps the 0.55s drop-in and the 0.35s leave", () => {
    expect(MOBILE_BRASS).toContain("0.55s");
    expect(MOBILE_BRASS).toContain("0.35s");
    expect(MOBILE_BRASS).toContain(".brass-float.leaving");
  });

  it("uses viewport keyframes without the desktop centering offset", () => {
    // The overlay fills the screen, so the -50% X shift the small
    // absolute float needs would push it half off-screen.
    expect(CSS_SRC).toContain("@keyframes brass-drop-full");
    expect(CSS_SRC).toContain("@keyframes brass-leave-full");
    const full = fnBody(CSS_SRC, "@keyframes brass-drop-full", "/* Phones:");
    expect(full).not.toContain("-50%");
    expect(full).toContain("translateY(-12%)");
    const leave = fnBody(CSS_SRC, "@keyframes brass-leave-full", "/* Phones:");
    expect(leave).not.toContain("-50%");
  });
});

describe("mobile gif and placeholder render big", () => {
  it("sizes the gif exactly like the card focus image", () => {
    expect(CARD_FOCUS_IMG).toContain("width: min(72vw, 300px)");
    // Plus an aspect-guarding term (360/640 art): short landscape
    // phones used to squash the gif when 80vh bound a fixed width.
    // Portrait sizing is unchanged — the new term only binds there.
    expect(MOBILE_BRASS).toContain(
      "width: min(72vw, 300px, calc(80vh * 360 / 640))",
    );
    // The desktop 220px cap must not clamp the big gif…
    expect(MOBILE_BRASS).toContain("max-width: min(72vw, 300px)");
    // …while a tall gif still fits the viewport height.
    expect(MOBILE_BRASS).toContain("max-height: 80vh");
  });

  it("renders the placeholder fallback big and bounded too", () => {
    expect(MOBILE_BRASS).toContain(".brass-placeholder");
    expect(MOBILE_BRASS).toContain("font-size: 24px");
    expect(MOBILE_BRASS).toContain("max-width: 84vw");
    // A long name wraps instead of overflowing a 320px screen.
    expect(MOBILE_BRASS).toContain("white-space: normal");
  });
});

describe("desktop float styling unchanged", () => {
  it("keeps the small absolute float at the panel top", () => {
    expect(DESKTOP_FLOAT).toContain("position: absolute");
    expect(DESKTOP_FLOAT).toContain("top: 10px");
    expect(DESKTOP_FLOAT).toContain("left: 50%");
    expect(DESKTOP_FLOAT).toContain("z-index: 5");
    expect(DESKTOP_FLOAT).toContain("brass-drop 0.55s");
  });

  it("keeps the small gif cap and the desktop keyframes", () => {
    expect(DESKTOP_IMG).toContain("max-width: 220px");
    expect(DESKTOP_IMG).toContain("max-height: 320px");
    expect(CSS_SRC).toContain("brass-leave 0.35s");
    const drop = fnBody(CSS_SRC, "@keyframes brass-drop {", "@keyframes brass-leave");
    expect(drop).toContain("translate(-50%, -130%)");
  });
});

describe("reduced motion still shows the drop without animating", () => {
  it("leaves the animation kill-switch covering both floats", () => {
    const at = CSS_SRC.lastIndexOf(".brass-float,");
    const rule = CSS_SRC.slice(at, CSS_SRC.indexOf("}", at) + 1);
    expect(rule).toContain(".brass-float.leaving");
    expect(rule).toContain("animation: none");
    // It sits after the phone block, so it wins on phones too.
    expect(at).toBeGreaterThan(CSS_SRC.indexOf("@keyframes brass-drop-full"));
  });
});

describe("drop lifecycle untouched by the presentation change", () => {
  it("still dismisses at speech end with the reply-length cap", () => {
    expect(WATCH_FN).toContain("isSpeaking()");
    expect(WATCH_FN).toContain("dismissDrop(float)");
    expect(WATCH_FN).toContain("dropDurationForReply(text)");
  });

  it("adds no tap-to-dismiss — speech end is the dismissal path", () => {
    expect(SHOW_FN).not.toContain("click");
    expect(SHOW_FN).not.toContain("pointerdown");
    expect(SHOW_FN).not.toContain("overlay.remove()");
  });

  it("keeps the placeholder fallback when the gif fails to load", () => {
    expect(SHOW_FN).toContain("brass-placeholder");
    expect(SHOW_FN).toContain('img.addEventListener("error", () => img.remove())');
  });
});
