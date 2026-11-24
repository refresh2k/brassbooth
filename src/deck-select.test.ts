import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const SETTINGS_VIEW = src("settings-view.ts");
const TAROT_VIEW = src("tarot-view.ts");
const STYLE = src("style.css");
const LAYER = src("styles/grimoire-layer.css");
const THEMES = src("styles/themes.css");

describe("deck picker native select", () => {
  it("lives on the Settings page, not the Tarot page", () => {
    expect(SETTINGS_VIEW).toContain('<select id="settings-deck-select"');
    expect(SETTINGS_VIEW).toContain('aria-label="Choose a deck"');
    // The Tarot page carries no picker at all — it silently uses the
    // stored deck.
    expect(TAROT_VIEW).not.toContain("settings-deck-select");
    expect(TAROT_VIEW).not.toContain("deck-select");
    expect(TAROT_VIEW).not.toContain("<select");
    expect(TAROT_VIEW).not.toContain("aria-label=\"Choose a deck\"");
  });

  it("sits with the theme and card settings", () => {
    const themeAt = SETTINGS_VIEW.indexOf('id="theme-select"');
    const deckAt = SETTINGS_VIEW.indexOf('id="settings-deck-select"');
    const backAt = SETTINGS_VIEW.indexOf('id="card-back-prompt"');
    expect(themeAt).toBeGreaterThan(-1);
    expect(deckAt).toBeGreaterThan(themeAt);
    expect(backAt).toBeGreaterThan(deckAt);
    expect(SETTINGS_VIEW).toContain("Tarot deck");
  });

  it("is a native select, not the custom toggle-and-menu", () => {
    // The custom dropdown treatment is gone from both views.
    for (const view of [SETTINGS_VIEW, TAROT_VIEW]) {
      expect(view).not.toContain("deck-picker");
      expect(view).not.toContain("deck-toggle");
      expect(view).not.toContain("deck-menu");
      expect(view).not.toContain("deck-card");
      expect(view).not.toContain("listbox");
      expect(view).not.toContain("aria-expanded");
      expect(view).not.toContain("Escape");
      expect(view).not.toContain("setDeckMenuOpen");
      expect(view).not.toContain("renderDeckPicker");
    }
  });

  it("lists every deck in DECKS by name, same values as before", () => {
    const picker = SETTINGS_VIEW.slice(
      SETTINGS_VIEW.indexOf("settings-deck-select"),
    );
    expect(picker).toContain("for (const d of DECKS)");
    expect(picker).toContain('document.createElement("option")');
    expect(picker).toContain("opt.value = d.id");
    expect(picker).toContain("opt.textContent = d.name");
    // Unselectable decks stay unpickable, as native options.
    expect(picker).toContain("opt.disabled = !d.selectable");
  });

  it("shows the current deck's blurb under the select", () => {
    expect(SETTINGS_VIEW).toContain('id="settings-deck-blurb"');
    expect(SETTINGS_VIEW).toContain("DECKS.find((d) => d.id === deck)?.blurb");
    expect(STYLE).toContain(".picker-blurb");
  });

  it("persists the choice and preloads the new deck's art on change", () => {
    const handler = SETTINGS_VIEW.slice(
      SETTINGS_VIEW.indexOf(
        'querySelector<HTMLSelectElement>("#settings-deck-select")',
      ),
    );
    expect(handler).toContain('addEventListener("change"');
    expect(handler).toContain("setDeck(deck)");
    // Switching decks warms the new deck's art in the background.
    expect(handler).toContain("preloadDeck(deck)");
  });

  it("refreshes the deck-backed surfaces on change, no stale deck", () => {
    const handler = SETTINGS_VIEW.slice(
      SETTINGS_VIEW.indexOf(
        'querySelector<HTMLSelectElement>("#settings-deck-select")',
      ),
    );
    // The card-back thumb below shows this deck's back.
    expect(handler).toContain("refreshBackThumb()");
    expect(handler).toContain("renderBackSection()");
    // The export section's Deck row rewrites in place, like Style.
    expect(handler).toContain("refreshExportedDeck?.()");
    expect(SETTINGS_VIEW).toContain("refreshExportedDeck = () => {");
    const refresh = SETTINGS_VIEW.slice(
      SETTINGS_VIEW.indexOf("refreshExportedDeck = () => {"),
    );
    expect(refresh.slice(0, 400)).toContain("doc.deck = deck");
    expect(refresh.slice(0, 400)).toContain("deckRow.textContent");
    expect(refresh.slice(0, 400)).toContain("exportPreview.textContent");
  });
});

describe("deck select shared styling", () => {
  it("joins the shared brass-pill dropdown family", () => {
    const shared = LAYER.slice(LAYER.indexOf("#settings-deck-select,"));
    const sharedBlock = shared.slice(0, shared.indexOf("}"));
    expect(sharedBlock).toContain("#oracle-select");
    expect(sharedBlock).toContain("#theme-select");
    expect(sharedBlock).toContain("#ch-select");
    expect(sharedBlock).toContain("var(--grad-brushed-brass)");
    expect(sharedBlock).toContain("border-radius: 999px");
    // Same shared treatment for hover and keyboard focus.
    expect(LAYER).toContain(
      "#settings-deck-select:hover,\n#oracle-select:hover,",
    );
    expect(LAYER).toContain(
      "#settings-deck-select:focus-visible,\n#oracle-select:focus-visible,",
    );
    // The old Tarot-page id is gone everywhere.
    expect(LAYER).not.toContain("#deck-select");
  });

  it("draws the matching chevron and keeps the phone type guard", () => {
    const chevron = LAYER.slice(LAYER.indexOf("Native arrow off"));
    expect(chevron.slice(0, 1200)).toContain("#settings-deck-select");
    expect(chevron.slice(0, 1200)).toContain("appearance: none");
    expect(chevron.slice(0, 1200)).toContain("data:image/svg+xml");
    // Phone type guard: selects keep 17px so iOS never zooms.
    const guard = LAYER.slice(LAYER.indexOf("@media (max-width: 560px)"));
    expect(guard).toContain("#settings-deck-select");
    expect(guard.slice(0, 250)).toContain("font-size: 17px");
  });

  it("pins the deck select dark-on-gold in classic", () => {
    expect(THEMES).toContain('html[data-theme="classic"] #settings-deck-select,');
    expect(THEMES).not.toContain("#deck-select");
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
