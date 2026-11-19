import { describe, expect, it } from "vitest";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { backArt, DECKS, deckDir, getDeck, resolveArt } from "./decks";
import { DECK } from "./deck";

const PUBLIC_DIR = fileURLToPath(new URL("../public", import.meta.url));

describe("decks", () => {
  it("lists three selectable decks, no reserved slot", () => {
    expect(DECKS.map((d) => d.id)).toEqual([
      "rider-waite",
      "brassworks",
      "burlesque",
    ]);
    expect(DECKS.every((d) => d.selectable)).toBe(true);
  });

  it("carries the picker blurbs", () => {
    expect(Object.fromEntries(DECKS.map((d) => [d.id, d.blurb]))).toEqual({
      "rider-waite": "Public-domain 1909 art.",
      brassworks: "Custom Firefly deck - dark navy and gold.",
      burlesque: "Custom Firefly deck - burlesque.",
    });
  });

  it("resolves every one of the 78 cards from its own deck directory", () => {
    expect(DECK).toHaveLength(78);
    for (const d of DECKS) {
      const dir = deckDir(d.id);
      const resolved = DECK.map((c) => resolveArt(c, d.id));
      expect(new Set(resolved).size).toBe(78);
      for (const [i, url] of resolved.entries()) {
        expect(url.startsWith(`${dir}/`)).toBe(true);
        expect(url).toBe(`${dir}/${DECK[i].file.split("/").pop()}`);
      }
    }
  });

  it("gives each deck its own directory and its own Back.jpg", () => {
    expect(Object.fromEntries(DECKS.map((d) => [d.id, deckDir(d.id)]))).toEqual(
      {
        "rider-waite": "/assets/cards-720",
        brassworks: "/assets/cards-dark",
        burlesque: "/assets/cards-burl",
      },
    );
    expect(backArt("rider-waite")).toBe("/assets/cards-720/Back.jpg");
    expect(backArt("brassworks")).toBe("/assets/cards-dark/Back.jpg");
    expect(backArt("burlesque")).toBe("/assets/cards-burl/Back.jpg");
  });

  it("ships every resolved file under public/assets, no fallback needed", () => {
    for (const d of DECKS) {
      const files = new Set(readdirSync(`${PUBLIC_DIR}${deckDir(d.id)}`));
      for (const card of DECK) {
        const file = resolveArt(card, d.id).split("/").pop()!;
        expect(files.has(file), `${d.id} is missing ${file}`).toBe(true);
      }
      expect(files.has("Back.jpg"), `${d.id} is missing Back.jpg`).toBe(true);
    }
  });

  it("spells the fixed burlesque filenames correctly", () => {
    const dir = `${PUBLIC_DIR}${deckDir("burlesque")}`;
    expect(existsSync(`${dir}/03_Empress.jpg`)).toBe(true);
    expect(existsSync(`${dir}/10_Wheel_of_Fortune.jpg`)).toBe(true);
    expect(existsSync(`${dir}/03_Emperess.jpg`)).toBe(false);
    expect(existsSync(`${dir}/10_Wheel_of_Fourtune.jpg`)).toBe(false);
  });

  it("defaults to Rider-Waite", () => {
    expect(getDeck()).toBe("rider-waite");
  });
});
