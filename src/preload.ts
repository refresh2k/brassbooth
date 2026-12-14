/**
 * Background image preload: warms the browser cache so remedy
 * portraits and tarot card art render instantly when shown.
 * Plain `new Image()` requests only — no service worker, no
 * offline manifest, no DOM changes. Kicks off after the first
 * paint (animation frame, then a yielded task) so it can never
 * block first render or input.
 */
import { DECK } from "./deck";
import { REMEDIES } from "./data/crystals-herbs";
import { backArt, getDeck, resolveArt, type DeckId } from "./decks";
import { remedyImgSrc } from "./remedy-art";

/** All 20 remedy specimen URLs. Pure. */
export function remedyPreloadUrls(): string[] {
  return REMEDIES.map((r) => remedyImgSrc(r.id));
}

/** Every card front in a deck plus its back. Pure. */
export function deckPreloadUrls(deck: DeckId): string[] {
  return [...DECK.map((card) => resolveArt(card, deck)), backArt(deck)];
}

/** Fetch each URL into the cache; the images attach nowhere. */
export function warmCache(urls: string[]): void {
  for (const url of urls) {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
  }
}

/** Preload all remedy portraits. */
export function preloadRemedies(): void {
  warmCache(remedyPreloadUrls());
}

/** Preload one deck's fronts and back. */
export function preloadDeck(deck: DeckId): void {
  warmCache(deckPreloadUrls(deck));
}

/**
 * Start preloading after first paint: remedies, the current deck,
 * and the waiting veil's book poster. The timeout yields so the
 * requests queue behind input.
 */
export function preloadAfterFirstRender(): void {
  const start = (): void => {
    preloadRemedies();
    preloadDeck(getDeck());
    // The veil's book poster, so the first reading wait shows art
    // instantly while the loop streams in.
    warmCache(["/booth/book-loop.jpg"]);
  };
  requestAnimationFrame(() => {
    window.setTimeout(start, 0);
  });
}
