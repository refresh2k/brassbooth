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

describe("deck menu unified look", () => {
  it("wraps the trigger and menu in one picker, no ghost pill", () => {
    expect(TAROT_VIEW).toContain("deck-picker");
    expect(TAROT_VIEW).toContain('class="deck-toggle"');
    expect(TAROT_VIEW).not.toContain("ghost deck-toggle");
    // Wrapper order: picker opens, then trigger, then menu.
    const picker = TAROT_VIEW.indexOf("deck-picker");
    const toggle = TAROT_VIEW.indexOf("deck-toggle");
    const menu = TAROT_VIEW.indexOf("deck-menu");
    expect(picker).toBeGreaterThan(-1);
    expect(picker).toBeLessThan(toggle);
    expect(toggle).toBeLessThan(menu);
  });

  it("keeps the collapsible behavior contract", () => {
    expect(TAROT_VIEW).toContain("deck-menu hidden");
    expect(TAROT_VIEW).toContain("listbox");
    expect(TAROT_VIEW).toContain("aria-expanded");
    expect(TAROT_VIEW).toContain("Escape");
    expect(TAROT_VIEW).toContain("deck-toggle-name");
    expect(TAROT_VIEW).toContain("aria-selected");
    // Picking a deck applies it, shows it on the trigger, collapses.
    expect(TAROT_VIEW).toContain("setDeck(deck)");
    expect(TAROT_VIEW).toContain("setDeckMenuOpen(false)");
    // The future custom-back entry still joins this pop-up list.
    expect(TAROT_VIEW).toContain("pop-up list");
  });

  it("gives the trigger and panel the same base material", () => {
    expect(STYLE).toContain(".deck-picker");
    const gold = "linear-gradient(165deg, #e3c46a 0%, #cfa92e 45%, #9a7a1c 100%)";
    const toggleBlock = STYLE.slice(STYLE.indexOf(".deck-toggle {"));
    expect(toggleBlock).toContain(gold);
    const menuBlock = STYLE.slice(STYLE.indexOf(".deck-menu {"));
    expect(menuBlock).toContain(gold);
  });

  it("fuses the open trigger to the panel, no gap", () => {
    expect(STYLE).toContain('.deck-toggle[aria-expanded="true"]');
    expect(STYLE).toContain("border-bottom-left-radius: 0");
    expect(STYLE).toContain("border-radius: 0 0 18px 18px");
    expect(STYLE).toContain("top: calc(100% - 1px)");
  });

  it("renders the decks as divider rows, not separate boxes", () => {
    const rowBlock = STYLE.slice(STYLE.indexOf(".deck-menu .deck-card {"));
    expect(rowBlock).toContain("background: transparent");
    expect(rowBlock).toContain("border: none");
    expect(rowBlock).toContain("border-radius: 0");
    expect(STYLE).toContain(".deck-menu .deck-card + .deck-card");
    // No inner gaps or padding turning rows back into boxes.
    const menuBlock = STYLE.slice(
      STYLE.indexOf(".deck-menu {"),
      STYLE.indexOf(".deck-menu.hidden"),
    );
    expect(menuBlock).toContain("padding: 0");
    expect(menuBlock).not.toContain("gap:");
  });

  it("keeps the selection state visible on the row", () => {
    expect(STYLE).toContain(".deck-menu .deck-card.current");
    expect(STYLE).toContain(
      ".deck-menu .deck-card.current .deck-name::after",
    );
  });

  it("shares the brushed brass in the grimoire layer", () => {
    // The trigger rule is shared with the two native selects now, so
    // the selector list starts ".deck-toggle," instead of ending "{".
    const triggerBlock = LAYER.slice(LAYER.indexOf(".deck-toggle,"));
    expect(triggerBlock).toContain("var(--grad-brushed-brass)");
    const menuBlock = LAYER.slice(LAYER.indexOf(".deck-menu {"));
    expect(menuBlock).toContain("var(--grad-brushed-brass)");
    const rowBlock = LAYER.slice(LAYER.indexOf(".deck-menu .deck-card {"));
    expect(rowBlock).toContain("background: transparent");
    expect(LAYER).toContain(".deck-menu .deck-card + .deck-card");
    expect(LAYER).toContain(".deck-menu .deck-card.current");
  });

  it("gives every dropdown one shared pill-rounded treatment", () => {
    // One rule set names all three closed controls.
    const shared = LAYER.slice(LAYER.indexOf(".deck-toggle,"));
    const sharedBlock = shared.slice(0, shared.indexOf("}"));
    expect(sharedBlock).toContain("#oracle-select");
    expect(sharedBlock).toContain("#theme-select");
    expect(sharedBlock).toContain("var(--grad-brushed-brass)");
    expect(sharedBlock).toContain("border-radius: 999px");
    // Same shared treatment for hover and keyboard focus.
    expect(LAYER).toContain(".deck-toggle:hover,\n#oracle-select:hover,");
    expect(LAYER).toContain(".deck-toggle:focus-visible,\n#oracle-select:focus-visible,");
  });

  it("rounds the menu and its rows, no boxy corners", () => {
    expect(LAYER).toContain("border-radius: 0 0 18px 18px");
    for (const css of [STYLE, LAYER]) {
      expect(css).toContain(".deck-menu .deck-card:last-child");
    }
    const lastRow = LAYER.slice(LAYER.indexOf(".deck-menu .deck-card:last-child"));
    expect(lastRow).toContain("border-bottom-left-radius: 18px");
    expect(lastRow).toContain("border-bottom-right-radius: 18px");
    expect(STYLE).not.toContain("border-radius: 0 0 12px 12px");
  });

  it("draws the selects a matching chevron over the brass", () => {
    const chevron = LAYER.slice(LAYER.indexOf("Native arrow off"));
    expect(chevron.slice(0, 1100)).toContain("appearance: none");
    expect(chevron.slice(0, 1100)).toContain("data:image/svg+xml");
    expect(chevron.slice(0, 1100)).toContain("var(--grad-brushed-brass)");
    // Phone type guard: selects keep 17px so iOS never zooms.
    const guard = LAYER.slice(LAYER.indexOf("@media (max-width: 560px)"));
    expect(guard).toContain("#theme-select");
    expect(guard.slice(0, 200)).toContain("font-size: 17px");
  });

  it("pins the selects dark-on-gold in classic", () => {
    expect(THEMES).toContain('html[data-theme="classic"] #oracle-select,');
    expect(THEMES).toContain('html[data-theme="classic"] #theme-select {');
  });

  it("pins the trigger dark-on-gold in classic", () => {
    expect(THEMES).toContain('html[data-theme="classic"] .deck-toggle,');
    expect(THEMES).toContain('html[data-theme="classic"] .deck-toggle-name,');
    expect(THEMES).toContain('html[data-theme="classic"] .deck-toggle-caret,');
    expect(THEMES).toContain(
      'html[data-theme="classic"] .deck-menu .deck-card.current {',
    );
  });
});
