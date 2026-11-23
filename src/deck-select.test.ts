import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const TAROT_VIEW = src("tarot-view.ts");
const STYLE = src("style.css");
const LAYER = src("styles/grimoire-layer.css");
const THEMES = src("styles/themes.css");

describe("deck picker native select", () => {
  it("is a native select, not the custom toggle-and-menu", () => {
    expect(TAROT_VIEW).toContain('<select id="deck-select"');
    expect(TAROT_VIEW).toContain('aria-label="Choose a deck"');
    // The custom dropdown treatment is gone from the view.
    expect(TAROT_VIEW).not.toContain("deck-picker");
    expect(TAROT_VIEW).not.toContain("deck-toggle");
    expect(TAROT_VIEW).not.toContain("deck-menu");
    expect(TAROT_VIEW).not.toContain("deck-card");
    expect(TAROT_VIEW).not.toContain("listbox");
    expect(TAROT_VIEW).not.toContain("aria-expanded");
    expect(TAROT_VIEW).not.toContain("Escape");
    expect(TAROT_VIEW).not.toContain("setDeckMenuOpen");
    expect(TAROT_VIEW).not.toContain("renderDeckPicker");
  });

  it("lists every deck in DECKS by name, same values as before", () => {
    const picker = TAROT_VIEW.slice(TAROT_VIEW.indexOf("deck-select"));
    expect(picker).toContain("for (const d of DECKS)");
    expect(picker).toContain('document.createElement("option")');
    expect(picker).toContain("opt.value = d.id");
    expect(picker).toContain("opt.textContent = d.name");
    // Unselectable decks stay unpickable, as native options.
    expect(picker).toContain("opt.disabled = !d.selectable");
  });

  it("shows the current deck's blurb under the select", () => {
    expect(TAROT_VIEW).toContain('id="deck-blurb"');
    expect(TAROT_VIEW).toContain("DECKS.find((d) => d.id === deck)?.blurb");
    expect(STYLE).toContain(".picker-blurb");
  });

  it("persists the choice and re-renders a dealt spread on change", () => {
    const handler = TAROT_VIEW.slice(
      TAROT_VIEW.indexOf('querySelector<HTMLSelectElement>("#deck-select")'),
    );
    expect(handler).toContain('addEventListener("change"');
    expect(handler).toContain("setDeck(deck)");
    expect(handler).toContain("if (cards.length > 0) renderSpread()");
    // Switching decks warms the new deck's art in the background.
    expect(handler).toContain("preloadDeck(deck)");
  });
});

describe("deck select shared styling", () => {
  it("joins the shared brass-pill dropdown family", () => {
    const shared = LAYER.slice(LAYER.indexOf("#deck-select,"));
    const sharedBlock = shared.slice(0, shared.indexOf("}"));
    expect(sharedBlock).toContain("#oracle-select");
    expect(sharedBlock).toContain("#theme-select");
    expect(sharedBlock).toContain("#ch-select");
    expect(sharedBlock).toContain("var(--grad-brushed-brass)");
    expect(sharedBlock).toContain("border-radius: 999px");
    // Same shared treatment for hover and keyboard focus.
    expect(LAYER).toContain("#deck-select:hover,\n#oracle-select:hover,");
    expect(LAYER).toContain("#deck-select:focus-visible,\n#oracle-select:focus-visible,");
  });

  it("draws the matching chevron and keeps the phone type guard", () => {
    const chevron = LAYER.slice(LAYER.indexOf("Native arrow off"));
    expect(chevron.slice(0, 1200)).toContain("#deck-select");
    expect(chevron.slice(0, 1200)).toContain("appearance: none");
    expect(chevron.slice(0, 1200)).toContain("data:image/svg+xml");
    // Phone type guard: selects keep 17px so iOS never zooms.
    const guard = LAYER.slice(LAYER.indexOf("@media (max-width: 560px)"));
    expect(guard).toContain("#deck-select");
    expect(guard.slice(0, 250)).toContain("font-size: 17px");
  });

  it("pins the deck select dark-on-gold in classic", () => {
    expect(THEMES).toContain('html[data-theme="classic"] #deck-select,');
  });

  it("leaves no custom deck-dropdown CSS behind", () => {
    for (const css of [STYLE, LAYER, THEMES]) {
      expect(css).not.toContain(".deck-toggle");
      expect(css).not.toContain(".deck-menu");
      expect(css).not.toContain(".deck-card");
      expect(css).not.toContain(".deck-name");
      expect(css).not.toContain(".deck-blurb");
      expect(css).not.toContain(".deck-picker");
    }
  });
});
