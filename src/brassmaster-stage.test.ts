import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  showStageAnimated,
  showStageStill,
  type StageFrame,
} from "./brassmaster-stage";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

function asset(name: string): Buffer {
  return readFileSync(
    fileURLToPath(new URL(`../public/assets/${name}`, import.meta.url)),
  );
}

const OUIJA_VIEW = src("ouija-view.ts");
const INTERVIEW_VIEW = src("interview-view.ts");
const STYLE = src("style.css");

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Template slices per oracle branch (brassmaster, crystal, board). */
function branchSlices(): { brassmaster: string; crystal: string; board: string } {
  const brassAt = OUIJA_VIEW.indexOf('aria-label="The Brassmaster"');
  const crystalAt = OUIJA_VIEW.indexOf('aria-label="Crystal ball"');
  const boardAt = OUIJA_VIEW.indexOf('aria-label="Board"');
  // The template ends where the picker wiring starts; past that is
  // shared JS, not branch markup.
  const templateEnd = OUIJA_VIEW.indexOf(
    'querySelector<HTMLSelectElement>("#oracle-select")',
  );
  return {
    brassmaster: OUIJA_VIEW.slice(brassAt, crystalAt),
    crystal: OUIJA_VIEW.slice(crystalAt, boardAt),
    board: OUIJA_VIEW.slice(boardAt, templateEnd),
  };
}

describe("brassmaster still asset", () => {
  it("ships a real PNG still alongside the GIF", () => {
    const still = asset("brassmaster-still.png");
    expect(still.length).toBeGreaterThan(1000);
    expect(still.subarray(0, 8).equals(PNG_MAGIC)).toBe(true);
  });
});

describe("brassmaster big stage", () => {
  it("stages him large above the speech without nameplate", () => {
    const { brassmaster } = branchSlices();
    expect(brassmaster).toContain('id="brassmaster-stage"');
    expect(brassmaster).not.toContain("brassmaster-nameplate");
    expect(brassmaster).not.toContain("brassmaster-medallion");
    // Stage above the speech paragraph.
    expect(brassmaster.indexOf("brassmaster-stage")).toBeLessThan(
      brassmaster.indexOf('id="spelled"'),
    );
  });

  it("shows the still by default with the animated GIF parked hidden", () => {
    const { brassmaster } = branchSlices();
    expect(brassmaster).toContain('src="/assets/brassmaster-still.png"');
    expect(brassmaster).toContain('src="/assets/brassmaster.gif"');
    expect(brassmaster).toContain("brassmaster-still");
    expect(brassmaster).toContain("brassmaster-live hidden");
  });

  it("falls back to the placeholder treatment, never a broken icon", () => {
    const { brassmaster } = branchSlices();
    expect(brassmaster).toContain("brass-placeholder hidden");
    expect(brassmaster).toContain("The Brassmaster");
    // Either image failing removes itself; both gone reveals the
    // placeholder.
    expect(OUIJA_VIEW).toContain("maybePlaceholder");
    expect(OUIJA_VIEW).toContain('addEventListener("error"');
  });

  it("is styled large: full panel width up to a portrait cap", () => {
    expect(STYLE).toContain(".brassmaster-stage");
    const stage = STYLE.slice(STYLE.indexOf(".brassmaster-stage {"));
    expect(stage.slice(0, 200)).toContain("justify-content: center");
    const img = STYLE.slice(STYLE.indexOf(".brassmaster-stage img {"));
    // The 52vh height budget rides as a width term (360/640 art), so
    // the box stays aspect-true instead of letterboxing when the cap
    // binds — still full panel width up to the 320px portrait cap.
    expect(img.slice(0, 300)).toContain(
      "width: min(100%, 320px, calc(52vh * 360 / 640))",
    );
  });

  it("hides the parked frame despite the display:block stage rule", () => {
    // `.brassmaster-stage img` (0,1,1) outranks plain `.hidden`
    // (0,1,0): without this override both frames show side by side.
    const parked = STYLE.slice(STYLE.indexOf(".brassmaster-stage img.hidden {"));
    expect(parked.slice(0, 100)).toContain("display: none");
  });

  it("appears ONLY on the brassmaster panel", () => {
    const { crystal, board } = branchSlices();
    for (const branch of [crystal, board]) {
      expect(branch).not.toContain("brassmaster-stage");
      expect(branch).not.toContain("brassmaster-still");
      expect(branch).not.toContain("brassmaster-live");
      expect(branch).not.toContain("tts-slot");
    }
  });
});

describe("brassmaster oracle voice", () => {
  it("mounts the shared tts-control, brassmaster-only", () => {
    expect(OUIJA_VIEW).toContain("mountTtsControl");
    expect(OUIJA_VIEW).toContain("if (isBrassmaster && stage)");
    expect(OUIJA_VIEW).toContain("getText: () => lastAnswer");
  });

  it("speaks the answer fire-and-forget; typing never waits on speech", () => {
    const landing = OUIJA_VIEW.slice(
      OUIJA_VIEW.indexOf("lastAnswer = answer"),
      OUIJA_VIEW.indexOf("await revealSpeech(answer, token)"),
    );
    expect(landing).toContain("tts");
    expect(landing).toContain(".speak(answer)");
    expect(landing).not.toContain("await");
  });

  it("swaps to the GIF when speech actually starts, back after", () => {
    // Immediate swap the moment playback starts…
    expect(OUIJA_VIEW).toContain('result === "spoken"');
    expect(OUIJA_VIEW).toContain("showAnimated()");
    // …plus a live-speech poller that parks the still on quiet…
    expect(OUIJA_VIEW).toContain("isSpeaking()");
    expect(OUIJA_VIEW).toContain("showStill()");
    expect(OUIJA_VIEW).toContain("quietReads");
    // …and retires when the view unmounts.
    expect(OUIJA_VIEW).toContain("clearInterval(stageTimer)");
  });

  it("swaps on speech regardless of reduced motion (state, not decor)", () => {
    // Regression pin for the desktop bug: both swap sites used to
    // hide behind `!reducedMotion`, so on desktops whose OS prefers
    // reduced motion the still stayed up while the voice played. The
    // swap is speaking-state feedback — it must track speech on every
    // platform. Neither the speak landing nor the speech poller may
    // mention reduced motion.
    const landing = OUIJA_VIEW.slice(
      OUIJA_VIEW.indexOf("lastAnswer = answer"),
      OUIJA_VIEW.indexOf("await revealSpeech(answer, token)"),
    );
    expect(landing).toContain('result === "spoken"');
    expect(landing).toContain("showAnimated()");
    expect(landing).not.toContain("reducedMotion");
    const poller = OUIJA_VIEW.slice(
      OUIJA_VIEW.indexOf("if (isSpeaking()) {"),
      OUIJA_VIEW.indexOf("}, 250);"),
    );
    expect(poller).toContain("showAnimated()");
    expect(poller).toContain("showStill()");
    expect(poller).not.toContain("reducedMotion");
  });

  it("still respects reduced motion for decorative motion", () => {
    // Only the speaking swap went unconditional: the typewriter
    // reveal still lands instantly and scrolling still goes instant
    // under reduced motion.
    expect(OUIJA_VIEW).toContain("if (reducedMotion) {");
    expect(OUIJA_VIEW).toContain('behavior: reducedMotion ? "auto" : "smooth",');
  });

  it("delegates the toggle to the shared stage helpers", () => {
    expect(OUIJA_VIEW).toContain('from "./brassmaster-stage"');
    expect(OUIJA_VIEW).toContain("showStageStill(stillImg, liveImg)");
    expect(OUIJA_VIEW).toContain("showStageAnimated(stillImg, liveImg)");
  });

  it("a new question stops speech and resets the stage to the still", () => {
    const submit = OUIJA_VIEW.slice(
      OUIJA_VIEW.indexOf("const token = ++runToken"),
      OUIJA_VIEW.indexOf('errBox.textContent = ""'),
    );
    expect(submit).toContain("tts?.stop()");
    expect(submit).toContain("showStill()");
  });

  it("board and crystal keep no auto-speech", () => {
    const other = OUIJA_VIEW.slice(
      OUIJA_VIEW.indexOf("} else if (isCrystal) await revealInOrb(answer, token);"),
    );
    expect(other).not.toContain(".speak(");
    expect(OUIJA_VIEW).not.toContain("revealInOrb(answer, token);\n        tts");
  });
});

describe("interview drop untouched", () => {
  it("keeps its own drop behavior with no still-swap staging", () => {
    expect(INTERVIEW_VIEW).toContain("function showBrassmaster");
    expect(INTERVIEW_VIEW).not.toContain("brassmaster-still");
    expect(INTERVIEW_VIEW).not.toContain("brassmaster-stage");
    expect(INTERVIEW_VIEW).not.toContain("showAnimated");
  });
});

/** Stub stage frame: the `.hidden` set is the visible/parks state. */
function stubFrame(
  hidden: boolean,
  connected = true,
): StageFrame & { hidden: () => boolean } {
  const classes = new Set<string>(hidden ? ["hidden"] : []);
  return {
    isConnected: connected,
    classList: {
      add: (cls: string): void => {
        classes.add(cls);
      },
      remove: (cls: string): void => {
        classes.delete(cls);
      },
    },
    hidden: (): boolean => classes.has("hidden"),
  };
}

describe("brassmaster stage swap", () => {
  it("speech start makes the GIF the visible image", () => {
    // Idle Oracle stage: the still shows, the GIF parks hidden.
    const still = stubFrame(false);
    const live = stubFrame(true);
    // The speak landing / speech poller calls this when playback
    // starts (see the wiring pins above).
    showStageAnimated(still, live);
    expect(still.hidden()).toBe(true);
    expect(live.hidden()).toBe(false);
  });

  it("speech end restores the still", () => {
    // Speaking Oracle stage: the GIF shows, the still parks hidden.
    const still = stubFrame(true);
    const live = stubFrame(false);
    // The poller's quiet reads call this once the voice ends.
    showStageStill(still, live);
    expect(still.hidden()).toBe(false);
    expect(live.hidden()).toBe(true);
  });

  it("runs a full speaking cycle: still, GIF, still", () => {
    const still = stubFrame(false);
    const live = stubFrame(true);
    showStageAnimated(still, live);
    expect([still.hidden(), live.hidden()]).toEqual([true, false]);
    showStageStill(still, live);
    expect([still.hidden(), live.hidden()]).toEqual([false, true]);
  });

  it("a dead GIF keeps the still: no swap, no throw", () => {
    // The GIF failed to load, so the view removed it
    // (`isConnected === false`): speech must leave the still up —
    // never a broken frame, never a stuck hidden still.
    const still = stubFrame(false);
    const live = stubFrame(true, false);
    expect(() => showStageAnimated(still, live)).not.toThrow();
    expect(still.hidden()).toBe(false);
    expect(live.hidden()).toBe(true);
  });

  it("a dead still still parks the GIF, without throwing", () => {
    // The still failed to load and was removed: going idle must park
    // the GIF and simply skip the missing still.
    const still = stubFrame(true, false);
    const live = stubFrame(false);
    expect(() => showStageStill(still, live)).not.toThrow();
    expect(live.hidden()).toBe(true);
  });

  it("repeat calls are stable (idempotent)", () => {
    const still = stubFrame(false);
    const live = stubFrame(true);
    showStageAnimated(still, live);
    showStageAnimated(still, live);
    expect([still.hidden(), live.hidden()]).toEqual([true, false]);
    showStageStill(still, live);
    showStageStill(still, live);
    expect([still.hidden(), live.hidden()]).toEqual([false, true]);
  });
});
