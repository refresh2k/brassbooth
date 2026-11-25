/**
 * Tarot daily-spread store: remembers that today's draw happened,
 * which positions are face-up, the reading text, and the deck in
 * use — so leaving the tab (or reloading) restores the spread
 * exactly as left. Same shape as the rune day-draw store: one
 * localStorage key holding a date-scoped payload. A payload from
 * any other date is ignored (never restored) and overwritten by
 * the next save, so stale entries need no cleanup pass.
 */
import { DECK, type Card } from "./deck";
import type { DeckId } from "./decks";

/** Local-calendar day boundary — the same one the seeded draw uses. */
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface TarotStoredCard {
  id: string;
  reversed: boolean;
}

export interface TarotStoredReading {
  /** Exactly the cleaned text that was displayed. */
  text: string;
  model: string;
}

export interface TarotSpreadState {
  /** YYYY-MM-DD local date this spread belongs to. */
  date: string;
  deck: DeckId;
  /** The three dealt cards; persisted explicitly so a shuffled
   * redraw (unseeded) restores identically too. */
  cards: TarotStoredCard[];
  /** Revealed position indexes (0..2), ascending. */
  revealed: number[];
  /** Null until a reading has been produced. */
  reading: TarotStoredReading | null;
}

const TAROT_KEY = "brass-booth-tarot-draw";

/** Today's stored spread, or null when none was dealt today. */
export function getTarotState(dateISO: string): TarotSpreadState | null {
  try {
    const raw = localStorage.getItem(TAROT_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as TarotSpreadState;
    if (state.date !== dateISO) return null;
    if (
      state.deck !== "rider-waite" &&
      state.deck !== "brassworks" &&
      state.deck !== "burlesque"
    ) {
      return null;
    }
    if (!Array.isArray(state.cards) || state.cards.length !== 3) return null;
    for (const c of state.cards) {
      if (typeof c.id !== "string" || typeof c.reversed !== "boolean") {
        return null;
      }
      if (!DECK.some((d) => d.id === c.id)) return null;
    }
    if (!Array.isArray(state.revealed)) return null;
    const seen = new Set<number>();
    for (const i of state.revealed) {
      if (!Number.isInteger(i) || i < 0 || i > 2 || seen.has(i)) return null;
      seen.add(i);
    }
    if (state.reading !== null) {
      if (
        typeof state.reading !== "object" ||
        typeof state.reading.text !== "string" ||
        state.reading.text.length === 0 ||
        typeof state.reading.model !== "string"
      ) {
        return null;
      }
    }
    return {
      date: state.date,
      deck: state.deck,
      cards: state.cards.map((c) => ({ id: c.id, reversed: c.reversed })),
      revealed: [...state.revealed].sort(),
      reading: state.reading
        ? { text: state.reading.text, model: state.reading.model }
        : null,
    };
  } catch {
    return null;
  }
}

export function saveTarotState(state: TarotSpreadState): void {
  try {
    localStorage.setItem(TAROT_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function clearTarotState(): void {
  try {
    localStorage.removeItem(TAROT_KEY);
  } catch {
    // ignore
  }
}

/**
 * Resolve a stored spread back to full cards, with each card's
 * reversed flag exactly as dealt. Null when any id is unknown.
 * Pure.
 */
export function cardsFromState(state: TarotSpreadState): Card[] | null {
  const cards: Card[] = [];
  for (const c of state.cards) {
    const found = DECK.find((d) => d.id === c.id);
    if (!found) return null;
    cards.push({ ...found, reversed: c.reversed });
  }
  return cards;
}
