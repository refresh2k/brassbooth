import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { crystalAnswerSize, spellable } from "./ouija-view";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const OUIJA_VIEW = src("ouija-view.ts");
const STYLE = src("style.css");
const DESKTOP = src("styles/desktop.css");

/** Template slices per oracle branch (brassmaster, crystal, board). */
function branchSlices(): { brassmaster: string; crystal: string; board: string } {
  const brassAt = OUIJA_VIEW.indexOf('aria-label="The Brassmaster"');
  const crystalAt = OUIJA_VIEW.indexOf('aria-label="Crystal ball"');
  const boardAt = OUIJA_VIEW.indexOf('aria-label="Board"');
  const templateEnd = OUIJA_VIEW.indexOf(
    'querySelector<HTMLSelectElement>("#oracle-select")',
  );
  return {
    brassmaster: OUIJA_VIEW.slice(brassAt, crystalAt),
    crystal: OUIJA_VIEW.slice(crystalAt, boardAt),
    board: OUIJA_VIEW.slice(boardAt, templateEnd),
  };
}

/** The on-ball answer section: the base rules live here, after the
 * earlier reduced-motion override of the same selector. */
const ANSWER_SECTION = STYLE.indexOf("/* On-ball answer:");

/** A CSS rule body: the text between the braces of the first match
 * at or after `from`. */
function rule(selector: string, from = 0): string {
  const at = STYLE.indexOf(selector, from);
  expect(at).toBeGreaterThanOrEqual(0);
  const open = STYLE.indexOf("{", at);
  const close = STYLE.indexOf("}", open);
  return STYLE.slice(open, close);
}

/** The on-ball answer rules (base, revealed, size steps). */
function answerRule(selector: string): string {
  return rule(selector, ANSWER_SECTION);
}

describe("crystal ball: the answer forms on the ball itself", () => {
  it("renders the answer text inside the orb, over the ball photo", () => {
    const { crystal } = branchSlices();
    expect(crystal).toContain("/crystal-ball.png");
    expect(crystal).toContain('class="crystal-answer"');
    // The one answer element sits inside the orb: after the orb
    // opens, before the stand below it.
    expect(crystal.match(/id="spelled"/g)?.length).toBe(1);
    const orb = crystal.indexOf('id="orb"');
    const spelled = crystal.indexOf('id="spelled"');
    const base = crystal.indexOf("crystal-base");
    expect(orb).toBeGreaterThanOrEqual(0);
    expect(spelled).toBeGreaterThan(orb);
    expect(base).toBeGreaterThan(spelled);
  });

  it("keeps the overlay order: photo, mist, answer, shine", () => {
    const { crystal } = branchSlices();
    const photo = crystal.indexOf("crystal-photo");
    const mist = crystal.indexOf("crystal-mist");
    const spelled = crystal.indexOf('id="spelled"');
    const shine = crystal.indexOf("crystal-shine");
    expect(photo).toBeGreaterThanOrEqual(0);
    expect(mist).toBeGreaterThan(photo);
    expect(spelled).toBeGreaterThan(mist);
    expect(shine).toBeGreaterThan(spelled);
  });

  it("has no separate answer block under the ball in crystal mode", () => {
    const { crystal } = branchSlices();
    // The on-ball text IS the answer: no board-style spelled line
    // survives anywhere in the crystal branch.
    expect(crystal).not.toContain("crystal-spelled");
    expect(crystal).not.toContain('class="spelled');
    // The orb closes before the wrap does — nothing answer-shaped
    // follows the ball except the source line.
    const afterOrb = crystal.slice(crystal.indexOf("crystal-base"));
    expect(afterOrb).not.toContain('id="spelled"');
  });

  it("keeps the answer a real, assistive-tech-readable live region", () => {
    const { crystal } = branchSlices();
    expect(crystal).toContain(
      '<p class="crystal-answer" id="spelled" aria-live="polite"></p>',
    );
    // The orb no longer hides its subtree: the live region must stay
    // in the accessibility tree. The decor carries aria-hidden now.
    expect(crystal).not.toContain('class="crystal-orb" id="orb" aria-hidden');
    expect(crystal).toContain('<div class="crystal-mist" aria-hidden="true">');
    expect(crystal).toContain('<div class="crystal-shine" aria-hidden="true">');
  });
});

describe("crystal ball: waiting and reveal states", () => {
  it("waits with mist only — no text on the ball while generating", () => {
    // The old waiting line is gone: nothing sits on the orb until
    // the reveal.
    expect(OUIJA_VIEW).not.toContain("Gazing into the mist");
    const submit = OUIJA_VIEW.slice(
      OUIJA_VIEW.indexOf("const token = ++runToken"),
      OUIJA_VIEW.indexOf("void (async () => {"),
    );
    // Crystal clears the answer… (the other modes keep their lines).
    expect(submit).toContain("The Brassmaster clears his throat…");
    expect(submit).toContain("Reaching spirits…");
    // …parks the answer element back to its bare class, and closes
    // the mist until the reveal parts it again.
    expect(submit).toContain('spelled.className = "crystal-answer"');
    expect(submit).toContain('orb?.classList.remove("scrying", "parted")');
  });

  it("reveals through the existing mist flow, fading the words in", () => {
    const reveal = OUIJA_VIEW.slice(
      OUIJA_VIEW.indexOf("async function revealInOrb"),
      OUIJA_VIEW.indexOf("async function revealSpeech"),
    );
    // Same theatrical sequencing: swirl, part, form letter by letter.
    expect(reveal).toContain('orb!.classList.add("scrying")');
    expect(reveal).toContain('orb!.classList.add("parted")');
    expect(reveal).toContain("spelled.textContent += ch");
    // The size step fits the answer to the orb, and .revealed fades
    // it in with the parting mist rather than snapping it on.
    expect(reveal).toContain("crystalAnswerSize(answer.length)");
    expect(reveal).toContain('spelled.classList.add("revealed")');
    // A long answer keeps its newest letters in view as it forms.
    expect(reveal).toContain("box.scrollTop = box.scrollHeight");
    // The call site is untouched — no speech on the crystal path.
    expect(OUIJA_VIEW).toContain(
      "} else if (isCrystal) await revealInOrb(answer, token);",
    );
    expect(OUIJA_VIEW).not.toContain("revealInOrb(answer, token);\n        tts");
  });
});

describe("crystal ball: length stepping", () => {
  it("steps down through xl → lg → md → sm to the xs floor", () => {
    expect(crystalAnswerSize(0)).toBe("xl");
    expect(crystalAnswerSize(14)).toBe("xl");
    expect(crystalAnswerSize(15)).toBe("lg");
    expect(crystalAnswerSize(48)).toBe("lg");
    expect(crystalAnswerSize(49)).toBe("md");
    expect(crystalAnswerSize(90)).toBe("md");
    expect(crystalAnswerSize(91)).toBe("sm");
    expect(crystalAnswerSize(120)).toBe("sm");
    expect(crystalAnswerSize(121)).toBe("xs");
  });

  it("floors very long answers at xs — the orb scrolls past that", () => {
    expect(crystalAnswerSize(500)).toBe("xs");
    expect(crystalAnswerSize(10000)).toBe("xs");
    // Past the floor the box scrolls internally (see the CSS pin
    // below): the size never drops under the floor.
    for (const len of [121, 300, 1000, 5000]) {
      expect(crystalAnswerSize(len)).toBe("xs");
    }
  });

  it("renders every real crystal answer at the xl display size", () => {
    // Crystal answers are spellable() phrases (at most 14 chars).
    const samples = [
      "TRUST IT",
      "YES QUIT NOW",
      spellable("Doubt your desires, friend"),
      spellable("SUPERCALIFRAGILISTIC"),
      spellable(""),
    ];
    for (const s of samples) {
      expect(s.length).toBeLessThanOrEqual(14);
      expect(crystalAnswerSize(s.length)).toBe("xl");
    }
  });
});

describe("crystal ball: on-ball styles", () => {
  it("centers the answer absolutely in the orb's inner circle", () => {
    const css = answerRule(".crystal-answer {");
    expect(css).toContain("position: absolute");
    expect(css).toContain("top: 50%");
    expect(css).toContain("left: 50%");
    expect(css).toContain("transform: translate(-50%, -50%)");
    expect(css).toContain("z-index: 3");
    // The middle 62% of the ball, centered both axes.
    expect(css).toContain("width: 62%");
    expect(css).toContain("max-height: 68%");
    expect(css).toContain("text-align: center");
  });

  it("scrolls internally past the floor instead of spilling", () => {
    const css = answerRule(".crystal-answer {");
    expect(css).toContain("overflow-y: auto");
    expect(css).toContain("overflow-wrap: break-word");
  });

  it("reads as forming mist: veil, glow, app fonts and palette", () => {
    const css = answerRule(".crystal-answer {");
    // Soft radial darkening behind the text — a mist cloud, no hard
    // box — since the photo's center runs bright.
    expect(css).toContain("radial-gradient");
    expect(css).toContain("rgba(4, 6, 14, 0)");
    expect(css).toContain("text-shadow");
    expect(css).toContain("font-family: var(--font-display)");
    expect(css).toContain("color: var(--sky-gold-light)");
  });

  it("fades in with the mist reveal rather than snapping on", () => {
    const css = answerRule(".crystal-answer {");
    expect(css).toContain("opacity: 0");
    expect(css).toContain("transition: opacity 1.1s ease");
    const revealed = answerRule(".crystal-answer.revealed {");
    expect(revealed).toContain("opacity: 1");
    // Reduced motion lands the text with no fade.
    const calm = STYLE.slice(
      STYLE.indexOf("@media (prefers-reduced-motion: reduce)"),
    );
    expect(calm).toContain(".crystal-answer");
    expect(calm).toContain("transition: none");
  });

  it("sizes each length step from 24px down to the 12px floor", () => {
    expect(answerRule(".crystal-answer.crystal-a-xl {")).toContain("font-size: 24px");
    expect(answerRule(".crystal-answer.crystal-a-lg {")).toContain("font-size: 20px");
    expect(answerRule(".crystal-answer.crystal-a-md {")).toContain("font-size: 16px");
    expect(answerRule(".crystal-answer.crystal-a-sm {")).toContain("font-size: 14px");
    expect(answerRule(".crystal-answer.crystal-a-xs {")).toContain("font-size: 12px");
  });
});

describe("crystal ball: stage fit and sibling oracles untouched", () => {
  it("keeps the orb/stage sizing rules working", () => {
    // The ball container still lives inside the viewport-capped
    // stage with its exact geometry: orb circle, photo alignment,
    // mist, shine, and swirl all keep their rules.
    expect(rule(".crystal-stage {")).toContain("width: min(64vw, 260px)");
    expect(rule(".crystal-stage {")).toContain("aspect-ratio: 1 / 1.42");
    expect(rule(".crystal-orb {")).toContain("border-radius: 50%");
    expect(rule(".crystal-orb {")).toContain("overflow: hidden");
    expect(rule(".crystal-photo {")).toContain("width: 105.49%");
    expect(STYLE).toContain(".crystal-mist");
    expect(STYLE).toContain(".crystal-shine");
    expect(STYLE).toContain("@keyframes crystal-swirl");
    // Desktop stages the oracle panel on the right, beside the
    // picker and question, with no viewport cap: the page scrolls
    // naturally.
    expect(DESKTOP).toContain('section[aria-label="Crystal ball"]');
    const stageAt = DESKTOP.indexOf('section[aria-label="Crystal ball"]');
    const stage = DESKTOP.slice(stageAt, DESKTOP.indexOf("}", stageAt));
    expect(stage).toContain("grid-column: 2;");
    expect(stage).toContain("grid-row: 3 / span 2;");
    expect(stage).not.toContain("position: sticky");
    expect(stage).not.toContain("max-height");
  });

  it("leaves the Brassmaster and board presentations alone", () => {
    const { brassmaster, board } = branchSlices();
    expect(brassmaster).toContain("brassmaster-speech");
    expect(brassmaster).toContain("tts-slot");
    expect(brassmaster).not.toContain("crystal-answer");
    expect(board).toContain('class="spelled"');
    expect(board).toContain("planchette");
    expect(board).not.toContain("crystal-answer");
    expect(STYLE).toContain(".brassmaster-speech");
    expect(rule(".spelled {")).toContain("letter-spacing: 0.3em");
  });
});
