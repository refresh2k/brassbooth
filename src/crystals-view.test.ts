import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { REMEDIES, recommendRemedy } from "./data/crystals-herbs";
import { suggestionCards } from "./crystals-view";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const VIEW = src("crystals-view.ts");
const MAIN = src("main.ts");
const STYLE = src("style.css");
const LAYER = src("styles/grimoire-layer.css");
const THEMES = src("styles/themes.css");

describe("cabinet: one dropdown, one card", () => {
  it("renders a single native select for the whole cabinet", () => {
    expect(VIEW).toContain('<select id="ch-select"');
    expect(VIEW).toContain('aria-label="Choose a crystal or herb"');
    // One control, no crystal/herb split inside it.
    expect(VIEW).not.toContain("<optgroup");
    expect(VIEW).not.toContain("GROUPS");
    expect(VIEW).not.toContain("ch-group");
    expect(VIEW).not.toContain("ch-names");
  });

  it("prompts from the label above, with a blank first option", () => {
    // The prompt text sits in the visible label, not the option —
    // too wide for the select box on mobile.
    expect(VIEW).toContain('<label class="span">Choose a crystal or herb');
    expect(VIEW).toContain('blank.value = ""');
    expect(VIEW).toContain('blank.textContent = ""');
    expect(VIEW).toContain("for (const r of REMEDIES)");
    expect(VIEW).toContain("opt.value = r.id");
    expect(VIEW).toContain("opt.textContent = r.name");
    // Unfiltered, the list is the whole dataset.
    expect(REMEDIES).toHaveLength(20);
  });

  it("shows the chosen remedy's card underneath, swapping on change", () => {
    expect(VIEW).toContain('<div id="ch-card"></div>');
    expect(VIEW).toContain('select.addEventListener("change"');
    expect(VIEW).toContain("card.replaceChildren()");
    expect(VIEW).toContain("card.append(remedyDetail(current))");
    // Blank selected means nothing chosen — no card underneath.
    expect(VIEW).toContain('selectedId = select.value === "" ? null : select.value');
    expect(VIEW).toContain(
      "const current = selectedId === null ? null : remedyById(selectedId)",
    );
    // The search never filters the dropdown, so a choice is never
    // cleared back to blank by typing.
    expect(VIEW).not.toContain("selectedId = null");
  });

  it("builds the card with name, portrait, detail, and ritual", () => {
    expect(VIEW).toContain('document.createElement("h3")');
    expect(VIEW).toContain('"remedy-kind"');
    expect(VIEW).toContain(
      'remedyImg(r.id, `${r.name} specimen`, "remedy-img")',
    );
    expect(VIEW).toContain("remedy-ritual");
    expect(VIEW).toContain("ritual-breath");
    expect(VIEW).toContain("ritual-mind");
    expect(VIEW).toContain("r.ritual.steps");
    expect(VIEW).toContain("remedy-tea");
  });
});

describe("cabinet suggestions as cards", () => {
  it("renders suggestion cards into a live region, empty without search", () => {
    expect(VIEW).toContain('<div id="ch-pick" aria-live="polite"></div>');
    expect(VIEW).toContain("pick.replaceChildren()");
    expect(VIEW).toContain("if (searching)");
    expect(VIEW).toContain('"The Booth suggests:"');
    expect(VIEW).toContain("pick.append(remedyDetail(r))");
    // No more text-line suggestion.
    expect(VIEW).not.toContain("suggestionLine");
  });

  it("leads with the top recommendation, capped at three", () => {
    for (const q of [
      "a sensitive phone call with a difficult person",
      "restless sleep",
      "dream work and tarot tonight",
      "zzz-no-match-zzz",
    ]) {
      const cards = suggestionCards(q);
      expect(cards.length).toBeGreaterThan(0);
      expect(cards.length).toBeLessThanOrEqual(3);
      expect(cards[0]).toBe(recommendRemedy(q));
      const ids = cards.map((r) => r.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("shows several cards when the suggestion is a combination", () => {
    // "sleep" troubles crystals and herbs alike: amethyst leads,
    // lavender and chamomile follow — one crystal, two herbs.
    const cards = suggestionCards("sleep");
    expect(cards).toHaveLength(3);
    expect(cards[0].id).toBe("amethyst");
    expect(cards.map((r) => r.id)).toEqual([
      "amethyst",
      "lavender",
      "chamomile",
    ]);
    expect(new Set(cards.map((r) => r.kind))).toEqual(
      new Set(["crystal", "herb"]),
    );
  });

  it("shows a lone card when only one remedy matches strongly", () => {
    const cards = suggestionCards("dream work and tarot tonight");
    expect(cards.map((r) => r.id)).toEqual(["mugwort"]);
  });
});

describe("dropdown always keeps the full cabinet", () => {
  it("offers blank plus all 20 remedies even while suggestions show", () => {
    // Options come from the whole dataset, never the search filter.
    expect(VIEW).toContain("for (const r of REMEDIES)");
    expect(VIEW).not.toContain("for (const r of shown)");
    expect(REMEDIES).toHaveLength(20);
    // ...while the suggestion cards still come from the typed query.
    expect(VIEW).toContain("for (const r of suggestionCards(q))");
    expect(suggestionCards("sleep")).toHaveLength(3);
  });
});

describe("cabinet kept behaviors", () => {
  it("shows Cabinet heading and the empty-search message", () => {
    expect(VIEW).toContain('count.textContent = "Cabinet"');
    expect(VIEW).toContain(
      "Nothing in the cabinet matches — try fewer words.",
    );
    expect(VIEW).toContain("emptyEl.hidden = shown.length !== 0");
  });

  it("keeps the recommendation logic itself untouched", () => {
    expect(VIEW).toContain("recommendRemedy(");
    expect(VIEW).toContain("REMEDIES.filter((r) => matches(r, q))");
    expect(VIEW).toContain("q.split(/\\s+/).every((tok) => hay.includes(tok))");
  });
});

describe("cabinet naming: the section reads Cabinet", () => {
  it("labels the nav tab Cabinet, keeping the crystals route", () => {
    expect(MAIN).toContain(
      '<a href="#/crystals" data-route="crystals">Cabinet</a>',
    );
    expect(MAIN).not.toContain(">Crystals<");
    // Route, data-route, and mount point untouched — display only.
    expect(MAIN).toContain('if (hash.startsWith("#/crystals")) return "crystals";');
    expect(MAIN).toContain("mountCrystalsView(view);");
  });

  it("heads the page Cabinet, keeping item copy untouched", () => {
    expect(VIEW).toContain("<h1>Cabinet</h1>");
    expect(VIEW).not.toContain("<h1>Crystals</h1>");
    expect(VIEW).toContain('<h2 id="ch-count">Cabinet</h2>');
    // Items still name crystals: the dropdown prompt and the data.
    expect(VIEW).toContain('<label class="span">Choose a crystal or herb');
    expect(VIEW).toContain('aria-label="Choose a crystal or herb"');
    expect(VIEW).toContain("./data/crystals-herbs");
    expect(REMEDIES).toHaveLength(20);
  });
});

describe("cabinet defaults: low-energy situation, blank picker", () => {
  it("intros with the two exact lines", () => {
    expect(VIEW).toContain(
      "Describe the situation, like a sensitive phone call or a restless night, and the Booth will pick a crystal or herb for you.",
    );
    expect(VIEW).toContain("Pick one yourself from the cabinet below.");
  });

  it("keeps the intro in a single lede so the desktop grid cannot overlap", () => {
    // desktop.css pins every masthead lede to one shared grid cell;
    // a second lede lands on top of the first (gibberish).
    expect(VIEW.match(/<p class="lede">/g)?.length).toBe(1);
  });

  it("opens with the low-energy situation showing suggestions", () => {
    expect(VIEW).toContain('const DEFAULT_SITUATION = "low energy"');
    expect(VIEW).toContain("search.value = DEFAULT_SITUATION");
    // The default is a real situation with real suggestions: Clear
    // Quartz lists "low energy", so it leads.
    expect(suggestionCards("low energy")[0].id).toBe("clear-quartz");
  });

  it("blanks the box when the visitor clicks into the default", () => {
    expect(VIEW).toContain('search.addEventListener("focus"');
    expect(VIEW).toContain("search.value === DEFAULT_SITUATION");
    expect(VIEW).toContain('search.value = ""');
  });

  it("opens the picker blank, with no card until a pick", () => {
    expect(VIEW).toContain("let selectedId: string | null = null;");
    expect(VIEW).not.toContain("Math.random() * REMEDIES.length");
  });
});

describe("cabinet scroll: a pick lands the dropdown at the top", () => {
  const onChange = (): string =>
    VIEW.slice(VIEW.indexOf('select.addEventListener("change"'));

  it("fires the dropdown scroll from the change handler only", () => {
    // Exactly one scroll call site, reached only through the helper.
    expect(VIEW.match(/window\.scrollBy/g)?.length).toBe(1);
    expect(VIEW).toContain("function scrollSelectToTop(");
    expect(onChange()).toContain("scrollSelectToTop(select)");
    expect(VIEW.match(/scrollSelectToTop\(select\)/g)?.length).toBe(1);
    // Mount and render carry no scroll: page load never moves.
    const renderFn = VIEW.slice(
      VIEW.indexOf("function render(): void {"),
      VIEW.indexOf('search.addEventListener("input", render);'),
    );
    expect(renderFn).not.toContain("scroll");
    const template = VIEW.slice(
      VIEW.indexOf("root.innerHTML = `"),
      VIEW.indexOf("function render(): void {"),
    );
    expect(template).not.toContain("scroll");
  });

  it("does not scroll when the blank placeholder is chosen", () => {
    // Blank means nothing chosen — the handler returns before
    // reaching the scroll.
    const handler = onChange();
    expect(handler).toContain("if (selectedId === null) return;");
    expect(handler.indexOf("if (selectedId === null) return;")).toBeLessThan(
      handler.indexOf("scrollSelectToTop(select)"),
    );
  });

  it("lands below the sticky bar with the shared offset approach", () => {
    expect(VIEW).toContain('document.querySelector(".topnav")');
    expect(VIEW).toContain("nav.getBoundingClientRect().bottom");
    expect(VIEW).toContain("select.getBoundingClientRect().top");
    expect(VIEW).toContain("CABINET_SCROLL_MARGIN = 8");
    expect(VIEW).toContain(
      "select.getBoundingClientRect().top - navBottom - CABINET_SCROLL_MARGIN",
    );
    // Down-only: a dropdown already at the top stays put.
    expect(VIEW).toContain("if (delta <= 0) return;");
  });

  it("scrolls smooth, instant under prefers-reduced-motion", () => {
    expect(VIEW).toContain('window.matchMedia(\n    "(prefers-reduced-motion: reduce)",\n  )');
    expect(VIEW).toContain('window.scrollBy({ top: delta, behavior: reduced ? "auto" : "smooth" });');
  });

  it("wins over the root engage-scroll on the same change, no double scroll", () => {
    // The change must not reach the root-level engage-scroll: the
    // dropdown-at-top position is this interaction's resting place.
    const handler = onChange();
    expect(handler).toContain("e.stopPropagation();");
    expect(handler.indexOf("e.stopPropagation();")).toBeLessThan(
      handler.indexOf("scrollSelectToTop(select)"),
    );
    // And the blank return comes first, so placeholder picks neither
    // block the shared scroll nor scroll themselves.
    expect(handler.indexOf("if (selectedId === null) return;")).toBeLessThan(
      handler.indexOf("e.stopPropagation();"),
    );
  });
});

describe("cabinet dropdown shared styling", () => {
  it("joins the shared brass-pill dropdown family", () => {
    const shared = LAYER.slice(LAYER.indexOf("#settings-deck-select,"));
    const sharedBlock = shared.slice(0, shared.indexOf("}"));
    expect(sharedBlock).toContain("#ch-select");
    expect(sharedBlock).toContain("border-radius: 999px");
    expect(LAYER).toContain("#ch-select:hover");
    expect(LAYER).toContain("#ch-select:focus-visible");
  });

  it("draws the matching chevron and keeps the phone type guard", () => {
    const chevron = LAYER.slice(LAYER.indexOf("Native arrow off"));
    expect(chevron.slice(0, 1200)).toContain("#ch-select");
    const guard = LAYER.slice(LAYER.indexOf("@media (max-width: 560px)"));
    expect(guard).toContain("#ch-select");
    expect(guard.slice(0, 250)).toContain("font-size: 17px");
  });

  it("pins the cabinet select dark-on-gold in classic", () => {
    expect(THEMES).toContain('html[data-theme="classic"] #ch-select,');
  });

  it("styles the card areas and drops the group accordion CSS", () => {
    expect(STYLE).toContain("#ch-card");
    expect(STYLE).toContain("#ch-pick");
    expect(STYLE).toContain(".ch-suggest-label");
    for (const css of [STYLE, LAYER]) {
      expect(css).not.toContain(".ch-group");
      expect(css).not.toContain(".ch-names");
      expect(css).not.toContain(".ch-name");
      expect(css).not.toContain(".ch-detail");
    }
  });
});
