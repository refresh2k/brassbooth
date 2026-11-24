import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DECK } from "./deck";
import { REMEDIES } from "./data/crystals-herbs";
import { DECKS } from "./decks";
import { deckPreloadUrls, remedyPreloadUrls } from "./preload";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const PRELOAD_SRC = src("preload.ts");
const MAIN_SRC = src("main.ts");
const SETTINGS_VIEW = src("settings-view.ts");

function publicPath(url: string): string {
  return fileURLToPath(new URL(`../public${url}`, import.meta.url));
}

describe("preload URL lists", () => {
  it("covers all 20 remedy portraits", () => {
    expect(REMEDIES).toHaveLength(20);
    expect(remedyPreloadUrls()).toEqual(
      REMEDIES.map((r) => `/assets/remedies/${r.id}.png`),
    );
  });

  it("covers every front plus the back for each deck", () => {
    expect(DECK).toHaveLength(78);
    for (const d of DECKS) {
      const urls = deckPreloadUrls(d.id);
      expect(urls).toHaveLength(79);
      expect(urls.slice(0, 78)).toEqual(
        DECK.map((card) => `${d.dir}/${card.file.split("/").pop()!}`),
      );
      expect(urls[78]).toBe(`${d.dir}/Back.jpg`);
    }
  });

  it("points only at files that exist on disk", () => {
    for (const url of remedyPreloadUrls()) {
      expect(existsSync(publicPath(url)), url).toBe(true);
    }
    for (const d of DECKS) {
      for (const url of deckPreloadUrls(d.id)) {
        expect(existsSync(publicPath(url)), url).toBe(true);
      }
    }
  });
});

describe("preload mechanism", () => {
  it("warms the cache with plain images, no service worker", () => {
    expect(PRELOAD_SRC).toContain("new Image()");
    expect(PRELOAD_SRC).toContain("img.src = url");
    expect(PRELOAD_SRC).not.toContain("serviceWorker");
    expect(PRELOAD_SRC).not.toContain("precache");
    expect(PRELOAD_SRC).not.toContain("caches.open");
  });

  it("starts after first paint and yields before fetching", () => {
    expect(PRELOAD_SRC).toContain("requestAnimationFrame");
    expect(PRELOAD_SRC).toContain("window.setTimeout(start, 0)");
    const kickoff = PRELOAD_SRC.slice(
      PRELOAD_SRC.indexOf("preloadAfterFirstRender"),
    );
    expect(kickoff).toContain("preloadRemedies()");
    expect(kickoff).toContain("preloadDeck(getDeck())");
  });

  it("kicks off from app startup with no visible UI change", () => {
    expect(MAIN_SRC).toContain('from "./preload"');
    expect(MAIN_SRC).toContain("preloadAfterFirstRender()");
    // The warm-up attaches images nowhere and writes no DOM.
    expect(PRELOAD_SRC).not.toContain("append");
    expect(PRELOAD_SRC).not.toContain("innerHTML");
  });

  it("preloads the newly selected deck when the deck changes", () => {
    expect(SETTINGS_VIEW).toContain('from "./preload"');
    const handler = SETTINGS_VIEW.slice(
      SETTINGS_VIEW.indexOf(
        'querySelector<HTMLSelectElement>("#settings-deck-select")',
      ),
    );
    expect(handler).toContain("preloadDeck(deck)");
    const changeAt = handler.indexOf('addEventListener("change"');
    const preloadAt = handler.indexOf("preloadDeck(deck)");
    expect(preloadAt).toBeGreaterThan(changeAt);
  });
});
