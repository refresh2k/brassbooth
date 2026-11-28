import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  FIRST_SCROLL_CLICK_SELECTOR,
  FIRST_SCROLL_MARGIN,
  FIRST_SCROLL_TARGETS,
  firstScrollDelta,
  isFirstScrollClick,
} from "./first-scroll";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const HELPER = src("first-scroll.ts");
const MAIN = src("main.ts");
const STYLE = src("style.css");
const TODAY = src("today-view.ts");
const CHART = src("chart-view.ts");
const TAROT = src("tarot-view.ts");
const CRYSTALS = src("crystals-view.ts");
const RUNES = src("runes-view.ts");
const CALENDAR = src("calendar-view.ts");
const DIARY = src("diary-view.ts");
const OUIJA = src("ouija-view.ts");
const PALM = src("palm-view.ts");
const SETTINGS = src("settings-view.ts");
const INTERVIEW = src("interview-view.ts");
const SUMMARY = src("summary-view.ts");
const WHEEL = src("wheel.ts");

describe("target mapping: every routed view but the exempt steps", () => {
  it("maps exactly the ten scrolling views to their first working section", () => {
    expect(FIRST_SCROLL_TARGETS).toEqual({
      today: "#today-main",
      chart: "#chart-result",
      tarot: 'section[aria-label="Draw"]',
      crystals: 'section[aria-label="Search"]',
      runes: ".rune-panel",
      calendar: 'section[aria-label="Month"]',
      diary: 'section[aria-labelledby="h-compose"]',
      ouija: 'section[aria-label="Ask"]',
      palm: 'section[aria-label="Palm photo"]',
      settings: 'section[aria-labelledby="h-device"]',
    });
  });

  it("leaves the interview and summary steps unmapped (exempt)", () => {
    const keys = Object.keys(FIRST_SCROLL_TARGETS);
    expect(keys).toHaveLength(10);
    for (const exempt of ["interview", "summary", "wheel"]) {
      expect(keys).not.toContain(exempt);
    }
  });
});

describe("targets exist in their views' templates", () => {
  it("points at hooks the views actually render", () => {
    expect(TODAY).toContain('id="today-main"');
    expect(CHART).toContain('id="chart-result"');
    expect(TAROT).toContain('aria-label="Draw"');
    expect(CRYSTALS).toContain('aria-label="Search"');
    expect(RUNES).toContain("rune-panel");
    expect(CALENDAR).toContain('aria-label="Month"');
    expect(DIARY).toContain('aria-labelledby="h-compose"');
    expect(OUIJA).toContain('aria-label="Ask"');
    expect(PALM).toContain('aria-label="Palm photo"');
    expect(SETTINGS).toContain('aria-labelledby="h-device"');
  });

  it("targets the first working section, below the intro and above the rest", () => {
    // Intro first, working section next, follow-ups after.
    expect(TAROT.indexOf("masthead")).toBeLessThan(TAROT.indexOf('aria-label="Draw"'));
    expect(TAROT.indexOf('aria-label="Draw"')).toBeLessThan(TAROT.indexOf('id="tarot-reading"'));
    expect(CHART.indexOf('id="chart-result"')).toBeLessThan(CHART.indexOf('id="chart-detail"'));
    expect(CRYSTALS.indexOf('aria-label="Search"')).toBeLessThan(
      CRYSTALS.indexOf('aria-label="Cabinet"'),
    );
    expect(DIARY.indexOf('aria-labelledby="h-compose"')).toBeLessThan(
      DIARY.indexOf('aria-labelledby="h-past"'),
    );
    expect(CALENDAR.indexOf('aria-label="Month"')).toBeLessThan(
      CALENDAR.indexOf('id="cal-detail"'),
    );
    // Today is a single working section now — no history panel follows it.
    expect(TODAY).toContain('id="today-main"');
    expect(TODAY).not.toContain('id="today-history"');
    expect(SETTINGS.indexOf('aria-labelledby="h-device"')).toBeLessThan(
      SETTINGS.indexOf('aria-labelledby="h-cloud"'),
    );
  });

  it("targets the sections holding the working controls", () => {
    // Tarot: draw button + spread live in the Draw section.
    const tarotDraw = TAROT.slice(TAROT.indexOf('aria-label="Draw"'));
    expect(tarotDraw.slice(0, tarotDraw.indexOf("</section>"))).toContain('id="btn-draw"');
    // Oracle: the ask form lives in the Ask section (below the picker).
    expect(OUIJA.indexOf('aria-label="Oracle"')).toBeLessThan(OUIJA.indexOf('aria-label="Ask"'));
    const ouijaAsk = OUIJA.slice(OUIJA.indexOf('aria-label="Ask"'));
    expect(ouijaAsk.slice(0, ouijaAsk.indexOf("</section>"))).toContain('id="ouija-form"');
    // Crystals: the Situation box lives in the Search section.
    const crystalsSearch = CRYSTALS.slice(CRYSTALS.indexOf('aria-label="Search"'));
    expect(crystalsSearch.slice(0, crystalsSearch.indexOf("</section>"))).toContain(
      'id="ch-search"',
    );
    // Runes: the pouch lives in the rune panel; palm: the file pick.
    const runePanel = RUNES.slice(RUNES.indexOf("rune-panel"));
    expect(runePanel.slice(0, runePanel.indexOf("</section>"))).toContain('id="pouch"');
    const palmPhoto = PALM.slice(PALM.indexOf('aria-label="Palm photo"'));
    expect(palmPhoto.slice(0, palmPhoto.indexOf("</section>"))).toContain('id="palm-file"');
    // Diary: the composer holds the words box; calendar: the grid.
    const diaryCompose = DIARY.slice(DIARY.indexOf('aria-labelledby="h-compose"'));
    expect(diaryCompose.slice(0, diaryCompose.indexOf("</section>"))).toContain('id="d-text"');
    const calMonth = CALENDAR.slice(CALENDAR.indexOf('aria-label="Month"'));
    expect(calMonth.slice(0, calMonth.indexOf("</section>"))).toContain('id="cal-grid"');
  });
});

describe("scroll decision: scroll down to the target, never yank", () => {
  it("scrolls a target sitting below the sticky bar down to just under it", () => {
    // Target top 500, bar bottom 60, 8px margin: scroll 432.
    expect(firstScrollDelta({ targetTop: 500, navBottom: 60 })).toBe(432);
  });

  it("is a no-op when the target already sits at the top (desktop)", () => {
    // Target top exactly at the landed position: nothing to do.
    expect(firstScrollDelta({ targetTop: 68, navBottom: 60 })).toBe(0);
    expect(firstScrollDelta({ targetTop: 64, navBottom: 60 })).toBe(0);
  });

  it("never yanks a visitor who already scrolled past the target", () => {
    expect(firstScrollDelta({ targetTop: -200, navBottom: 60 })).toBe(0);
    expect(firstScrollDelta({ targetTop: 0, navBottom: 60 })).toBe(0);
    expect(firstScrollDelta({ targetTop: 60, navBottom: 60 })).toBe(0);
  });

  it("lands below the bar even without one, with an 8px margin", () => {
    expect(FIRST_SCROLL_MARGIN).toBe(8);
    expect(firstScrollDelta({ targetTop: 300, navBottom: 0 })).toBe(292);
  });
});

describe("trigger: the first qualifying interaction", () => {
  it("counts a click on a control, nothing else", () => {
    const onControl = { closest: (_sel: string) => ({}) };
    const onText = { closest: (_sel: string) => null };
    expect(isFirstScrollClick(onControl)).toBe(true);
    expect(isFirstScrollClick(onText)).toBe(false);
    expect(isFirstScrollClick(null)).toBe(false);
    expect(isFirstScrollClick(undefined)).toBe(false);
    expect(isFirstScrollClick({})).toBe(false);
  });

  it("tests the click against the shared control selector", () => {
    let seen = "";
    const el = {
      closest: (sel: string) => {
        seen = sel;
        return null;
      },
    };
    expect(isFirstScrollClick(el)).toBe(false);
    expect(seen).toBe(FIRST_SCROLL_CLICK_SELECTOR);
  });

  it("covers every control family the spec names", () => {
    for (const family of [
      "button",
      "select",
      "input",
      "textarea",
      "a",
      "label",
      "summary",
      "details",
      '[role="button"]',
      '[role="option"]',
      '[role="listbox"]',
      ".ouija-cell",
    ]) {
      expect(FIRST_SCROLL_CLICK_SELECTOR).toContain(family);
    }
  });

  it("matches the spec's example controls in the views", () => {
    // Tarot: the draw button and the flip cards are buttons.
    expect(TAROT).toContain('<button type="button" class="gold" id="btn-draw"');
    expect(TAROT).toContain('document.createElement("button")');
    expect(TAROT).toContain("card-flip");
    // Chart: the Houses toggle and menu options are buttons; the
    // wheel's planet/house nodes carry role="button".
    expect(CHART).toContain('id="house-toggle"');
    expect(CHART).toContain('document.createElement("button")');
    expect(WHEEL).toContain('role: "button"');
    // Runes: the pouch is a button; oracle: the board cells carry it.
    expect(RUNES).toContain('<button type="button" class="rune-pouch" id="pouch"');
    expect(OUIJA).toContain("ouija-cell");
    // Calendar days, crystals cabinet + search, diary words, palm
    // photo, today generate: all in the covered families.
    expect(CALENDAR).toContain("cal-day");
    expect(CRYSTALS).toContain('<select id="ch-select"');
    expect(CRYSTALS).toContain('<input id="ch-search"');
    expect(DIARY).toContain('<textarea id="d-text"');
    expect(PALM).toContain('<input id="palm-file" type="file"');
    expect(TODAY).toContain('id="btn-generate"');
  });

  it("listens for clicks, typed input, and control changes", () => {
    expect(HELPER).toContain('root.addEventListener("click", onClick);');
    expect(HELPER).toContain('root.addEventListener("input", onInput);');
    expect(HELPER).toContain('root.addEventListener("change", onChange);');
    // Clicks must land on a control; typed input and changes count whole.
    expect(HELPER).toContain("if (!isFirstScrollClick(e.target)) return;");
    expect(HELPER).toContain("const onInput = (): void => {\n    fire();\n  };");
    expect(HELPER).toContain("const onChange = (): void => {\n    fire();\n  };");
  });
});

describe("once per mount, never on load", () => {
  it("fires once, then removes every listener", () => {
    expect(HELPER).toContain("if (fired) return;");
    expect(HELPER).toContain("fired = true;");
    expect(HELPER).toContain('root.removeEventListener("click", onClick);');
    expect(HELPER).toContain('root.removeEventListener("input", onInput);');
    expect(HELPER).toContain('root.removeEventListener("change", onChange);');
  });

  it("never scrolls while arming — the scroll runs in the handler only", () => {
    const armHead = HELPER.slice(
      HELPER.indexOf("export function armFirstScroll"),
      HELPER.indexOf("const fire = "),
    );
    expect(armHead).not.toContain("scrollBy");
    expect(armHead).not.toContain("scrollIntoView");
    // Exactly one scroll call site in the helper, inside fire().
    expect(HELPER.match(/window\.scrollBy/g)?.length).toBe(1);
    expect(HELPER.slice(HELPER.indexOf("const fire = "))).toContain("window.scrollBy");
  });

  it("re-arming a root drops the previous arming first", () => {
    const arm = HELPER.slice(HELPER.indexOf("export function armFirstScroll"));
    expect(arm.slice(0, 200)).toContain("disarmFirstScroll(root);");
    // A null or unmapped view id only disarms — the exempt path.
    expect(HELPER).toContain("if (selector === undefined) return;");
  });
});

describe("motion and the sticky header", () => {
  it("scrolls smooth, instant under prefers-reduced-motion", () => {
    expect(HELPER).toContain('window.matchMedia(\n      "(prefers-reduced-motion: reduce)",\n    )');
    expect(HELPER).toContain('window.scrollBy({ top: delta, behavior: reduced ? "auto" : "smooth" });');
  });

  it("lands the target below the sticky brass bar's live bottom edge", () => {
    expect(HELPER).toContain('document.querySelector(".topnav")');
    expect(HELPER).toContain("nav.getBoundingClientRect().bottom");
    expect(HELPER).toContain("navBottom");
    // One offset scroll carries it — no scrollIntoView in the helper.
    expect(HELPER).not.toContain("scrollIntoView");
  });

  it("the brass bar is sticky on every width", () => {
    const bar = STYLE.slice(STYLE.indexOf(".topnav {"));
    expect(bar.slice(0, bar.indexOf("}"))).toContain("position: sticky;");
    expect(bar.slice(0, bar.indexOf("}"))).toContain("top: 0;");
  });
});

describe("one shared mechanism; interview and summary exempt", () => {
  it("wires from main.ts only — no view carries scroll code", () => {
    for (const [name, view] of [
      ["tarot", TAROT],
      ["chart", CHART],
      ["crystals", CRYSTALS],
      ["runes", RUNES],
      ["ouija", OUIJA],
      ["palm", PALM],
      ["today", TODAY],
      ["diary", DIARY],
      ["calendar", CALENDAR],
      ["settings", SETTINGS],
      ["interview", INTERVIEW],
      ["summary", SUMMARY],
    ] as Array<[string, string]>) {
      expect(view, name).not.toContain("first-scroll");
      expect(view, name).not.toContain("armFirstScroll");
    }
    expect(MAIN).toContain('import { armFirstScroll } from "./first-scroll";');
    expect(MAIN).toContain("armFirstScroll(view, route);");
  });

  it("disarms on the exempt interview and summary branches", () => {
    expect(MAIN).toContain("armFirstScroll(summaryView, null);");
    expect(MAIN).toContain("armFirstScroll(interviewView, null);");
    // The interview keeps owning its scrolling, untouched.
    expect(INTERVIEW).toContain("revealAskControl");
    expect(INTERVIEW).toContain("scrollAskIntoBand");
  });
});
