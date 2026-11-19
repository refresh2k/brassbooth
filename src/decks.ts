/**
 * Deck picker: three full 78-card decks, each served entirely from
 * its own asset directory. The card back follows the selected deck
 * (each deck's own Back.jpg). The choice persists on this device.
 */
import type { Card } from "./deck";

export type DeckId = "rider-waite" | "brassworks" | "burlesque";

export interface DeckMeta {
  id: DeckId;
  name: string;
  blurb: string;
  selectable: boolean;
  /** Asset directory serving all 78 fronts plus Back.jpg. */
  dir: string;
}

export const DECKS: DeckMeta[] = [
  {
    id: "rider-waite",
    name: "Rider-Waite",
    blurb: "Public-domain 1909 art.",
    selectable: true,
    dir: "/assets/cards-720",
  },
  {
    id: "brassworks",
    name: "Brassworks",
    blurb: "Custom Firefly deck - dark navy and gold.",
    selectable: true,
    dir: "/assets/cards-dark",
  },
  {
    id: "burlesque",
    name: "Burlesque",
    blurb: "Custom Firefly deck - burlesque.",
    selectable: true,
    dir: "/assets/cards-burl",
  },
];

const DECK_KEY = "brass-booth-deck";

export function getDeck(): DeckId {
  try {
    const v = localStorage.getItem(DECK_KEY);
    if (v === "rider-waite" || v === "brassworks" || v === "burlesque") {
      return v;
    }
  } catch {
    // ignore
  }
  return "rider-waite";
}

export function setDeck(id: DeckId): void {
  try {
    localStorage.setItem(DECK_KEY, id);
  } catch {
    // ignore
  }
}

/** Asset directory for a deck. */
export function deckDir(deck: DeckId): string {
  return DECKS.find((d) => d.id === deck)!.dir;
}

/** Resolve display art for a card from its own deck directory. Pure. */
export function resolveArt(card: Card, deck: DeckId): string {
  const file = card.file.split("/").pop()!;
  return `${deckDir(deck)}/${file}`;
}

/** The card back follows the selected deck. Pure. */
export function backArt(deck: DeckId): string {
  return `${deckDir(deck)}/Back.jpg`;
}
