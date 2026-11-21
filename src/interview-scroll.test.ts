import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  INTERVIEW_REVEAL_MOBILE_QUERY,
  askRevealPlan,
  askScrollDelta,
} from "./interview-view";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const INTERVIEW_SRC = src("interview-view.ts");

/** Slice one block out of a source file for ordering checks. */
function block(
  source: string,
  startMarker: string,
  endMarker: string,
): string {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  return source.slice(start, end);
}

const RENDER_ASK = block(
  INTERVIEW_SRC,
  "function renderAsk(): void {",
  "function askError(message: string)",
);
const REVEAL_FN = block(
  INTERVIEW_SRC,
  "function revealAskControl",
  "function scrollAskIntoBand",
);
const SCROLL_FN = block(
  INTERVIEW_SRC,
  "function scrollAskIntoBand",
  "function renderAsk(): void {",
);
const THREAD_FN = block(
  INTERVIEW_SRC,
  "function renderThread(turns: Turn[]): void {",
  "function currentStep(): Step | null {",
);
const COMPLETE_BRANCH = block(
  INTERVIEW_SRC,
  "Interview complete",
  'revealAskControl("complete")',
);

describe("ask reveal plan", () => {
  it("sends open questions to the textarea, focused", () => {
    expect(askRevealPlan("open")).toEqual({
      selector: "#ask-text",
      focus: true,
    });
  });

  it("sends birth-place to the place box, focused", () => {
    expect(askRevealPlan("birth-place")).toEqual({
      selector: "#ask-place",
      focus: true,
    });
  });

  it("sends birth-moment to the dial, unfocused", () => {
    expect(askRevealPlan("birth-moment")).toEqual({
      selector: "#ask-dial",
      focus: false,
    });
  });

  it("sends tarot to the spread, unfocused", () => {
    expect(askRevealPlan("tarot")).toEqual({
      selector: "#ask-spread",
      focus: false,
    });
  });

  it("sends completion to the buttons, never stealing focus", () => {
    expect(askRevealPlan("complete")).toEqual({
      selector: ".row",
      focus: false,
    });
  });

  it("gates the reveal scroll on the phone breakpoint", () => {
    expect(INTERVIEW_REVEAL_MOBILE_QUERY).toBe("(max-width: 560px)");
  });
});

describe("ask scroll delta against a stubbed viewport", () => {
  it("centers a control sitting below the fold", () => {
    // Control center 940, band center 422: page scrolls down 518.
    expect(
      askScrollDelta({
        controlTop: 900,
        controlBottom: 980,
        viewTop: 0,
        viewHeight: 844,
        navBottom: 0,
      }),
    ).toBe(518);
  });

  it("scrolls up for a control above the viewport", () => {
    expect(
      askScrollDelta({
        controlTop: -200,
        controlBottom: -120,
        viewTop: 0,
        viewHeight: 844,
        navBottom: 0,
      }),
    ).toBe(-582);
  });

  it("stays put when the control already fits — no jitter", () => {
    expect(
      askScrollDelta({
        controlTop: 400,
        controlBottom: 480,
        viewTop: 0,
        viewHeight: 844,
        navBottom: 0,
      }),
    ).toBe(0);
  });

  it("scrolls a fitting box once the keyboard shrinks the viewport", () => {
    const box = { controlTop: 500, controlBottom: 580, viewTop: 0, navBottom: 0 };
    // Full 844px viewport: the box fits, no scroll.
    expect(askScrollDelta({ ...box, viewHeight: 844 })).toBe(0);
    // Keyboard up, 494px visible: the box is under it — scroll 293.
    expect(askScrollDelta({ ...box, viewHeight: 494 })).toBe(293);
  });

  it("centers below the sticky nav, not the raw viewport", () => {
    const geom = {
      controlTop: 900,
      controlBottom: 980,
      viewTop: 0,
      viewHeight: 844,
    };
    expect(askScrollDelta({ ...geom, navBottom: 0 })).toBe(518);
    // Nav steals the top 60px: the band center drops 30px with it.
    expect(askScrollDelta({ ...geom, navBottom: 60 })).toBe(488);
  });

  it("pins a control taller than the band under the nav", () => {
    expect(
      askScrollDelta({
        controlTop: 900,
        controlBottom: 1900,
        viewTop: 0,
        viewHeight: 844,
        navBottom: 0,
      }),
    ).toBe(900);
    expect(
      askScrollDelta({
        controlTop: 900,
        controlBottom: 1900,
        viewTop: 0,
        viewHeight: 844,
        navBottom: 60,
      }),
    ).toBe(840);
  });

  it("centers a slightly clipped control instead of nudging it", () => {
    // Bottom edge 26px under the fold: center 850 vs band center 422.
    expect(
      askScrollDelta({
        controlTop: 830,
        controlBottom: 870,
        viewTop: 0,
        viewHeight: 844,
        navBottom: 0,
      }),
    ).toBe(428);
  });
});

describe("renderAsk reveals every step", () => {
  it("reveals the step's primary control after each render", () => {
    expect(RENDER_ASK).toContain("revealAskControl(step.kind)");
  });

  it("reveals the completion buttons without focusing them", () => {
    expect(RENDER_ASK).toContain('revealAskControl("complete")');
    expect(COMPLETE_BRANCH).not.toContain(".focus(");
  });

  it("scrolls only through the reveal helper, never inline", () => {
    expect(RENDER_ASK).not.toContain("window.scroll");
    expect(RENDER_ASK).not.toContain("scrollIntoView");
  });
});

describe("reveal focuses first, then scrolls", () => {
  it("focuses the box before scrolling so the keyboard opens first", () => {
    const focusAt = REVEAL_FN.indexOf(".focus(");
    const scrollAt = REVEAL_FN.indexOf("scrollAskIntoBand(el)");
    expect(focusAt).toBeGreaterThan(-1);
    expect(scrollAt).toBeGreaterThan(focusAt);
  });

  it("focuses without scrolling — the reveal scroll owns the viewport", () => {
    expect(REVEAL_FN).toContain("el.focus({ preventScroll: true })");
  });

  it("only focuses steps whose plan asks for it", () => {
    expect(REVEAL_FN).toContain("if (plan.focus) el.focus({ preventScroll: true });");
  });
});

describe("desktop keeps today's behavior", () => {
  it("returns before any page scroll on desktop widths", () => {
    const gate =
      "if (!window.matchMedia(INTERVIEW_REVEAL_MOBILE_QUERY).matches) return;";
    expect(REVEAL_FN).toContain(gate);
    expect(REVEAL_FN.indexOf(gate)).toBeLessThan(
      REVEAL_FN.indexOf("scrollAskIntoBand(el)"),
    );
  });

  it("keeps the desktop focus (focus runs before the width gate)", () => {
    const focusAt = REVEAL_FN.indexOf("el.focus({ preventScroll: true })");
    const gateAt = REVEAL_FN.indexOf("INTERVIEW_REVEAL_MOBILE_QUERY");
    expect(focusAt).toBeGreaterThan(-1);
    expect(focusAt).toBeLessThan(gateAt);
  });
});

describe("keyboard-landing rescroll", () => {
  it("re-scrolls once when the keyboard resizes the visual viewport", () => {
    expect(REVEAL_FN).toContain("window.visualViewport");
    expect(REVEAL_FN).toContain('vv.addEventListener("resize", rescroll)');
    expect(REVEAL_FN).toContain("if (el.isConnected) scrollAskIntoBand(el);");
  });

  it("drops the rescroll listener when no keyboard comes", () => {
    expect(REVEAL_FN).toContain('vv.removeEventListener("resize", rescroll)');
    expect(REVEAL_FN).toContain("}, 1200);");
  });

  it("never rescrolls for steps without a keyboard", () => {
    const gate = "if (!plan.focus || !window.visualViewport) return;";
    expect(REVEAL_FN).toContain(gate);
    expect(REVEAL_FN.indexOf(gate)).toBeLessThan(
      REVEAL_FN.indexOf('vv.addEventListener("resize", rescroll)'),
    );
  });
});

describe("reveal scroll geometry", () => {
  it("measures against the visual viewport and the sticky nav", () => {
    expect(SCROLL_FN).toContain("visualViewport");
    expect(SCROLL_FN).toContain("offsetTop");
    expect(SCROLL_FN).toContain('".topnav"');
    expect(SCROLL_FN).toContain("getBoundingClientRect");
  });

  it("scrolls the page instantly and only when unsettled", () => {
    expect(SCROLL_FN).toContain(
      "if (delta !== 0) window.scrollBy({ top: delta, behavior: \"auto\" });",
    );
    expect(REVEAL_FN).not.toContain("smooth");
    expect(SCROLL_FN).not.toContain("smooth");
  });
});

describe("reveal leaves the thread alone", () => {
  it("keeps renderThread's own scrolling as-is", () => {
    expect(THREAD_FN).toContain("thread.scrollTop = thread.scrollHeight;");
  });

  it("never reveals from the thread path", () => {
    expect(THREAD_FN).not.toContain("revealAskControl");
    expect(THREAD_FN).not.toContain("scrollAskIntoBand");
    expect(THREAD_FN).not.toContain("matchMedia");
  });
});
