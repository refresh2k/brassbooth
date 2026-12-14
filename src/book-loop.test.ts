import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { veilMarkup } from "./waiting-veil";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const VEIL = src("waiting-veil.ts");
const DIARY_VIEW = src("diary-view.ts");
const STYLE = src("style.css");
const PRELOAD_SRC = src("preload.ts");

describe("book loop assets", () => {
  it("ships the looping video and its poster in public/", () => {
    for (const file of ["book-loop.mp4", "book-loop.jpg"]) {
      const p = fileURLToPath(new URL(`../public/${file}`, import.meta.url));
      expect(existsSync(p), file).toBe(true);
    }
  });
});

describe("book loop on the waiting veil", () => {
  it("pops the looping book video over the storm while a reading loads", () => {
    const html = veilMarkup("Reading the cards…");
    expect(html).toContain("waiting-veil-book");
    expect(html).toContain("/booth/book-loop.mp4");
    expect(html).toContain("/booth/book-loop.jpg");
    expect(html).toContain(" muted ");
    expect(html).toContain(" loop ");
    expect(html).toContain("playsinline");
  });

  it("plays the book only when motion is allowed, poster otherwise", () => {
    expect(VEIL).toContain('querySelector("video.waiting-veil-book")');
    expect(VEIL).toContain("if (!reduced && book)");
    expect(VEIL).toContain("book.play()");
  });

  it("warms the book poster after first paint for instant first waits", () => {
    expect(PRELOAD_SRC).toContain('warmCache(["/booth/book-loop.jpg"])');
  });
});

describe("book loop on the diary page", () => {
  it("embeds the looping book video with its poster", () => {
    expect(DIARY_VIEW).toContain("diary-book");
    expect(DIARY_VIEW).toContain("/booth/book-loop.mp4");
    expect(DIARY_VIEW).toContain("/booth/book-loop.jpg");
    expect(DIARY_VIEW).toContain(" autoplay ");
    expect(DIARY_VIEW).toContain(" muted ");
    expect(DIARY_VIEW).toContain(" loop ");
    expect(DIARY_VIEW).toContain("playsinline");
  });
});

describe("book loop style", () => {
  it("frames both book videos", () => {
    expect(STYLE).toContain(".waiting-veil-book {");
    expect(STYLE).toContain(".diary-book");
  });
});
