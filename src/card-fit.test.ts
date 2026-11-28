import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fitFrameToImage } from "./card-fit";
import { DECK } from "./deck";
import { backArt, DECKS, deckDir, resolveArt } from "./decks";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

function asset(path: string): Buffer {
  return readFileSync(
    fileURLToPath(new URL(`../public/${path}`, import.meta.url)),
  );
}

const STYLE = src("style.css");
const DESKTOP = src("styles/desktop.css");
const TAROT_VIEW = src("tarot-view.ts");
const INTERVIEW_VIEW = src("interview-view.ts");
const SETTINGS_VIEW = src("settings-view.ts");

/** Image dimensions straight from the file bytes — no decoder dep. */
function jpegSize(buf: Buffer): { w: number; h: number } {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error("not a JPEG");
  let i = 2;
  while (i + 8 < buf.length) {
    if (buf[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = buf[i + 1];
    // Standalone markers carry no length.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      i += 2;
      continue;
    }
    const len = buf.readUInt16BE(i + 2);
    // Start-of-frame (baseline/progressive/etc), minus the
    // non-image C4/C8/CC markers.
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc
    ) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error("no SOF found");
}

function pngSize(buf: Buffer): { w: number; h: number } {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

function gifSize(buf: Buffer): { w: number; h: number } {
  if (buf.toString("ascii", 0, 6) !== "GIF89a") throw new Error("not a GIF89a");
  return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
}

function cardSize(deckDirName: string, file: string): { w: number; h: number } {
  const buf = asset(`assets/${deckDirName}/${file}`);
  return jpegSize(buf);
}

function base(file: string): string {
  return file.split("/").pop()!;
}

describe("no-crop: served card art, measured from the files", () => {
  it("serves 78 fronts per deck plus each deck's own back", () => {
    expect(DECK.length).toBe(78);
    expect(DECKS.map((d) => d.id).sort()).toEqual([
      "brassworks",
      "burlesque",
      "rider-waite",
    ]);
  });

  it("burlesque: every front and the back are 1696x2528", () => {
    const dir = deckDir("burlesque");
    for (const card of DECK) {
      const file = base(resolveArt(card, "burlesque"));
      expect([file, cardSize(dir.replace("/assets/", ""), file)]).toEqual([
        file,
        { w: 1696, h: 2528 },
      ]);
    }
    expect(cardSize(dir.replace("/assets/", ""), base(backArt("burlesque")))).toEqual({
      w: 1696,
      h: 2528,
    });
  });

  it("brassworks: 1696x2528 fronts, a 1460x2320 back, two odd fronts", () => {
    const sub = deckDir("brassworks").replace("/assets/", "");
    const odd: Record<string, { w: number; h: number }> = {};
    for (const card of DECK) {
      const file = base(resolveArt(card, "brassworks"));
      const size = cardSize(sub, file);
      if (size.w !== 1696 || size.h !== 2528) odd[file] = size;
    }
    // Exactly two served fronts differ — both covered at runtime by
    // fitFrameToImage syncing the frame to the natural size.
    expect(odd).toEqual({
      "Cups02.jpg": { w: 816, h: 1299 },
      "Pents05.jpg": { w: 1696, h: 2560 },
    });
    expect(cardSize(sub, base(backArt("brassworks")))).toEqual({
      w: 1460,
      h: 2320,
    });
  });

  it("rider-waite: every front is 720x1200 with a 1451x2313 back", () => {
    const sub = deckDir("rider-waite").replace("/assets/", "");
    for (const card of DECK) {
      const file = base(resolveArt(card, "rider-waite"));
      expect([file, cardSize(sub, file)]).toEqual([file, { w: 720, h: 1200 }]);
    }
    expect(cardSize(sub, base(backArt("rider-waite")))).toEqual({
      w: 1451,
      h: 2313,
    });
  });

  it("brassmaster still and GIF are both 360x640", () => {
    expect(pngSize(asset("assets/brassmaster-still.png"))).toEqual({
      w: 360,
      h: 640,
    });
    expect(gifSize(asset("assets/brassmaster.gif"))).toEqual({
      w: 360,
      h: 640,
    });
  });
});

describe("no-crop: declared frame ratios match the measured art", () => {
  it("keys every frame off #view[data-deck] per deck and face", () => {
    for (const deck of ["burlesque", "brassworks", "rider-waite"]) {
      expect(STYLE).toContain(`#view[data-deck="${deck}"]`);
    }
    expect(STYLE).toContain(".card-flip:not(.revealed) .card-inner");
    expect(STYLE).toContain(".card-flip.revealed .card-inner");
  });

  it("declares each measured ratio exactly", () => {
    expect(STYLE).toContain("aspect-ratio: 1696 / 2528");
    expect(STYLE).toContain("aspect-ratio: 1460 / 2320");
    expect(STYLE).toContain("aspect-ratio: 1451 / 2313");
    expect(STYLE).toContain("aspect-ratio: 720 / 1200");
    // The old one-shape-fits-all frame is gone.
    expect(STYLE).not.toContain("aspect-ratio: 2 / 3.4");
  });

  it("keeps cover on deck art, contain only on the custom-back state", () => {
    const face = STYLE.slice(STYLE.indexOf(".card-face {"));
    expect(face.slice(0, 300)).toContain("object-fit: cover");
    const custom = STYLE.slice(
      STYLE.indexOf(".card-face.card-back-img.custom-back {"),
    );
    expect(custom.slice(0, 200)).toContain("object-fit: contain");
  });

  it("flows the desktop row in place: no rail, no viewport caps", () => {
    // The Tarot page is header, cards, reading in normal document
    // flow: no left rail, no viewport height caps, no internal
    // scroll boxes. The card table centers at a stage-like width
    // while the per-deck frame ratios in style.css keep every face
    // exact (zero crop) at whatever width results.
    expect(DESKTOP).not.toContain("--tarot-card-h");
    expect(DESKTOP).not.toContain("--tarot-card-w");
    expect(DESKTOP).not.toContain("tarot-history");
    expect(DESKTOP).not.toContain("#deck-select");
    expect(DESKTOP).toContain("#view:has(#spread) #spread");
    const row = DESKTOP.slice(DESKTOP.indexOf("#view:has(#spread) #spread"));
    expect(row.slice(0, 200)).toContain("max-width: 920px");
    expect(row.slice(0, 200)).toContain("margin-left: auto");
    expect(row.slice(0, 200)).toContain("margin-right: auto");
  });
});

describe("no-crop: views wire the mechanism", () => {
  it("both spreads set data-deck and exact-fit each shown face", () => {
    for (const view of [TAROT_VIEW, INTERVIEW_VIEW]) {
      expect(view).toContain('from "./card-fit"');
      expect(view).toContain("root.dataset.deck = deck");
      expect(view).toContain("fitFrameToImage(inner, backImg)");
      expect(view).toContain("fitFrameToImage(inner, front)");
      expect(view).toContain(
        'backImg.classList.toggle("custom-back", src !== backArt(deck))',
      );
    }
  });

  it("settings syncs both thumbnails to their exact aspects", () => {
    expect(SETTINGS_VIEW).toContain('from "./card-fit"');
    expect(SETTINGS_VIEW).toContain(
      "fitFrameToImage(backCurrent, backCurrent)",
    );
    expect(SETTINGS_VIEW).toContain("fitFrameToImage(backPreview, backPreview)");
  });
});

describe("oracle desktop layout", () => {
  it("stacks picker and ask on the left, stages the oracle on the right", () => {
    // The Oracle grid: title and divider span, the picker and the
    // question stack on the left, and the oracle's stage (board,
    // crystal, or Brassmaster) holds the right column beside both.
    expect(DESKTOP).toContain("#app:has(#oracle-select)");
    // The left rail is gone: no rail width anywhere.
    expect(DESKTOP).not.toContain("--dk-rail");
    const gridAt = DESKTOP.indexOf("#view:has(#oracle-select) {");
    expect(gridAt).toBeGreaterThanOrEqual(0);
    const grid = DESKTOP.slice(gridAt, DESKTOP.indexOf("}", gridAt));
    expect(grid).toContain(
      "grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);",
    );
    const stageAt = DESKTOP.indexOf(
      '#view:has(#oracle-select) > section[aria-label="Board"]',
    );
    expect(stageAt).toBeGreaterThanOrEqual(0);
    const stage = DESKTOP.slice(stageAt, DESKTOP.indexOf("}", stageAt));
    expect(stage).toContain('section[aria-label="Crystal ball"]');
    expect(stage).toContain('section[aria-label="The Brassmaster"]');
    expect(stage).toContain("grid-column: 2;");
    expect(stage).toContain("grid-row: 3 / span 2;");
    expect(stage).not.toContain("position: sticky");
    expect(stage).not.toContain("max-height");
    const pickerAt = DESKTOP.indexOf(
      "#view:has(#oracle-select) > section:has(#oracle-select) {",
    );
    expect(pickerAt).toBeGreaterThanOrEqual(0);
    const picker = DESKTOP.slice(pickerAt, DESKTOP.indexOf("}", pickerAt));
    expect(picker).toContain("grid-column: 1;");
    expect(picker).toContain("grid-row: 3;");
    const askAt = DESKTOP.indexOf(
      '#view:has(#oracle-select) > section[aria-label="Ask"] {',
    );
    expect(askAt).toBeGreaterThanOrEqual(0);
    const ask = DESKTOP.slice(askAt, DESKTOP.indexOf("}", askAt));
    expect(ask).toContain("grid-column: 1;");
    expect(ask).toContain("grid-row: 4;");
    expect(DESKTOP).toContain("#view:has(#oracle-select) .brassmaster-stage img {");
  });
});

describe("no-crop: brassmaster renders aspect-true on every path", () => {
  it("carries the stage's 52vh budget as an aspect-true width term", () => {
    const img = STYLE.slice(STYLE.indexOf(".brassmaster-stage img {"));
    expect(img.slice(0, 300)).toContain("calc(52vh * 360 / 640)");
    expect(img.slice(0, 400)).toContain("object-fit: contain");
  });

  it("keeps the desktop stage height-driven and ratio-true", () => {
    const img = DESKTOP.slice(
      DESKTOP.indexOf(
        "#view:has(#oracle-select) .brassmaster-stage img {",
      ),
    );
    // Fixed height + auto width derives the width from the art's own
    // ratio, so the box always equals the art.
    expect(img.slice(0, 300)).toContain("width: auto");
    expect(img.slice(0, 300)).toContain("height: clamp(");
  });
});

describe("fitFrameToImage", () => {
  function stub(naturalWidth: number, naturalHeight: number) {
    const listeners: Record<string, (() => void)[]> = {};
    const frame = {
      isConnected: true,
      style: {} as Record<string, string>,
    };
    const img = {
      isConnected: true,
      naturalWidth,
      naturalHeight,
      addEventListener: (type: string, fn: () => void): void => {
        (listeners[type] ??= []).push(fn);
      },
    };
    return { frame, img, listeners };
  }

  it("sets the frame to the image's exact aspect", () => {
    const { frame, img } = stub(1696, 2528);
    fitFrameToImage(
      frame as unknown as HTMLElement,
      img as unknown as HTMLImageElement,
    );
    expect(frame.style.aspectRatio).toBe("1696 / 2528");
  });

  it("re-applies on load for not-yet-decoded images", () => {
    const { frame, img, listeners } = stub(0, 0);
    fitFrameToImage(
      frame as unknown as HTMLElement,
      img as unknown as HTMLImageElement,
    );
    expect(frame.style.aspectRatio).toBeUndefined();
    img.naturalWidth = 816;
    img.naturalHeight = 1299;
    for (const fn of listeners["load"] ?? []) fn();
    expect(frame.style.aspectRatio).toBe("816 / 1299");
  });

  it("leaves detached nodes alone", () => {
    const { frame, img } = stub(1696, 2528);
    frame.isConnected = false;
    fitFrameToImage(
      frame as unknown as HTMLElement,
      img as unknown as HTMLImageElement,
    );
    expect(frame.style.aspectRatio).toBeUndefined();
  });
});
