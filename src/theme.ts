/**
 * Booth style picker: three whole-page styles, same layout, different
 * colors (like the three card decks). Brassworks (default) is the
 * current grimoire theme; Witchy is darker moonlit violet/silver;
 * Classic is cream/parchment with deep reds and classic gold. The
 * choice persists on this device, like the deck picker, and applies
 * as a data-theme attribute on the root element.
 */

export type ThemeId = "brassworks" | "witchy" | "classic";

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  blurb: string;
}

export const THEMES: ThemeMeta[] = [
  {
    id: "brassworks",
    name: "Brassworks",
    blurb: "The grimoire booth, brass and oxblood.",
  },
  {
    id: "witchy",
    name: "Witchy",
    blurb: "Moonlit violet and silver.",
  },
  {
    id: "classic",
    name: "Classic",
    blurb: "Parchment, deep reds, classic gold.",
  },
];

const THEME_KEY = "brass-booth-theme";

export function getTheme(): ThemeId {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === "brassworks" || v === "witchy" || v === "classic") {
      return v;
    }
  } catch {
    // ignore
  }
  return "brassworks";
}

export function setTheme(id: ThemeId): void {
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {
    // ignore
  }
}

/** Apply the style to the page root. Pure DOM effect, no storage. */
export function applyTheme(id: ThemeId): void {
  document.documentElement.dataset.theme = id;
}
