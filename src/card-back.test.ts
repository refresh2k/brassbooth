import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { backArt } from "./decks";
import {
  CARD_BACK_IMAGE_MODEL,
  backSrc,
  buildCardBackPrompt,
  friendlyCardBackError,
  selectBackSrc,
  tryGeneratePreview,
} from "./card-back";
import {
  deleteCustomBackImage,
  getActiveBack,
  getCustomBackImage,
  saveCustomBackImage,
  setActiveBack,
} from "./store";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const CARD_BACK_SRC = src("card-back.ts");
const SETTINGS_SRC = src("settings-view.ts");
const TAROT_SRC = src("tarot-view.ts");
const INTERVIEW_SRC = src("interview-view.ts");
const STYLE = src("style.css");

// Node has no IndexedDB, so the persistence tests install a minimal
// fake that implements exactly the surface store.ts uses (open,
// transaction, get/put/delete/clear). The fake's maps live outside
// any module, so a module reload still reads what was written.
interface FakeRequest {
  result: unknown;
  error: unknown;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
  onupgradeneeded: (() => void) | null;
}

function installFakeIndexedDB(): void {
  const stores = new Map<string, Map<string, unknown>>();
  const db = {
    objectStoreNames: { contains: (n: string) => stores.has(n) },
    createObjectStore: (n: string) => {
      stores.set(n, new Map());
    },
    transaction: (_name: string, _mode: string) => ({
      objectStore: (n: string) => {
        let m = stores.get(n);
        if (!m) {
          m = new Map();
          stores.set(n, m);
        }
        const store = m;
        return {
          get: (k: string) => {
            const req: FakeRequest = {
              result: store.has(k) ? store.get(k) : undefined,
              error: null,
              onsuccess: null,
              onerror: null,
              onupgradeneeded: null,
            };
            queueMicrotask(() => req.onsuccess?.());
            return req;
          },
          put: (v: unknown, k: string) => {
            store.set(k, v);
            const req: FakeRequest = {
              result: undefined,
              error: null,
              onsuccess: null,
              onerror: null,
              onupgradeneeded: null,
            };
            queueMicrotask(() => req.onsuccess?.());
            return req;
          },
          delete: (k: string) => {
            store.delete(k);
            const req: FakeRequest = {
              result: undefined,
              error: null,
              onsuccess: null,
              onerror: null,
              onupgradeneeded: null,
            };
            queueMicrotask(() => req.onsuccess?.());
            return req;
          },
          clear: () => {
            store.clear();
            const req: FakeRequest = {
              result: undefined,
              error: null,
              onsuccess: null,
              onerror: null,
              onupgradeneeded: null,
            };
            queueMicrotask(() => req.onsuccess?.());
            return req;
          },
        };
      },
    }),
    close: () => {},
  };
  vi.stubGlobal("indexedDB", {
    open: () => {
      const req: FakeRequest = {
        result: db,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  });
}

/** An IndexedDB whose open always fails (private mode, corruption). */
function installBrokenIndexedDB(): void {
  vi.stubGlobal("indexedDB", {
    open: () => {
      const req: FakeRequest = {
        result: undefined,
        error: new Error("open failed"),
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => req.onerror?.());
      return req;
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const FAKE_BACK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA";

describe("card-back prompt framing", () => {
  it("wraps the user description in the fixed portrait framing", () => {
    const prompt = buildCardBackPrompt("clockwork owls and brass moons");
    expect(prompt).toContain("clockwork owls and brass moons");
    expect(prompt).toContain("Portrait tarot card back");
    expect(prompt).toContain("5:8");
    expect(prompt).toContain("symmetrical");
    expect(prompt).toContain("border");
    expect(prompt).toContain("no letters");
    expect(prompt).toContain("no words");
  });

  it("trims and caps long descriptions", () => {
    const prompt = buildCardBackPrompt("  owls  ");
    expect(prompt).toContain("featuring owls");
    const long = buildCardBackPrompt("x".repeat(500));
    expect(long).toContain("x".repeat(300));
    expect(long).not.toContain("x".repeat(301));
  });

  it("still frames an empty description as a card back", () => {
    const prompt = buildCardBackPrompt("   ");
    expect(prompt).toContain("card-back design");
    expect(prompt).not.toContain("featuring");
  });
});

describe("selectBackSrc", () => {
  it("renders the custom image when active and present", () => {
    expect(
      selectBackSrc({ active: "custom", custom: FAKE_BACK }, "brassworks"),
    ).toBe(FAKE_BACK);
  });

  it("renders the deck back when the deck back is active", () => {
    for (const deck of ["rider-waite", "brassworks", "burlesque"] as const) {
      expect(
        selectBackSrc({ active: "deck", custom: FAKE_BACK }, deck),
      ).toBe(backArt(deck));
    }
  });

  it("falls back to the deck back when custom is active but missing", () => {
    for (const deck of ["rider-waite", "brassworks", "burlesque"] as const) {
      expect(selectBackSrc({ active: "custom", custom: null }, deck)).toBe(
        backArt(deck),
      );
    }
  });
});

describe("custom back persistence", () => {
  it("starts with no custom back and the deck back active", async () => {
    installFakeIndexedDB();
    expect(await getCustomBackImage()).toBeNull();
    expect(await getActiveBack()).toBe("deck");
    expect(await backSrc("rider-waite")).toBe(backArt("rider-waite"));
  });

  it("saving a back persists across a simulated reload", async () => {
    installFakeIndexedDB();
    await saveCustomBackImage(FAKE_BACK);
    await setActiveBack("custom");
    // Simulated reload: drop every module and read fresh — only the
    // (device-persisted) IndexedDB keeps the bytes.
    vi.resetModules();
    const freshStore = await import("./store");
    const freshBack = await import("./card-back");
    expect(await freshStore.getCustomBackImage()).toBe(FAKE_BACK);
    expect(await freshStore.getActiveBack()).toBe("custom");
    expect(await freshBack.backSrc("brassworks")).toBe(FAKE_BACK);
  });

  it("reverting to the deck back keeps the saved image for later", async () => {
    installFakeIndexedDB();
    await saveCustomBackImage(FAKE_BACK);
    await setActiveBack("custom");
    expect(await backSrc("burlesque")).toBe(FAKE_BACK);
    await setActiveBack("deck");
    expect(await backSrc("burlesque")).toBe(backArt("burlesque"));
    expect(await getCustomBackImage()).toBe(FAKE_BACK);
    await setActiveBack("custom");
    expect(await backSrc("burlesque")).toBe(FAKE_BACK);
  });

  it("deleting the custom back restores the deck back", async () => {
    installFakeIndexedDB();
    await saveCustomBackImage(FAKE_BACK);
    await setActiveBack("custom");
    await deleteCustomBackImage();
    expect(await getCustomBackImage()).toBeNull();
    expect(await getActiveBack()).toBe("deck");
    expect(await backSrc("rider-waite")).toBe(backArt("rider-waite"));
  });

  it("a broken store still resolves the deck back, never throws", async () => {
    installBrokenIndexedDB();
    await expect(backSrc("brassworks")).resolves.toBe(
      backArt("brassworks"),
    );
  });
});

describe("generation failure behavior", () => {
  it("maps quota exhaustion to a plain sentence", () => {
    expect(friendlyCardBackError(new Error("429 RESOURCE_EXHAUSTED"))).toContain(
      "reached the limit for card-back designs",
    );
    expect(friendlyCardBackError(new Error("429 RESOURCE_EXHAUSTED"))).toContain(
      "unchanged",
    );
  });

  it("passes the offline message through, everything else stays plain", () => {
    expect(
      friendlyCardBackError(new Error("You're offline — reconnect.")),
    ).toContain("offline");
    expect(friendlyCardBackError(new Error("weird 500"))).toContain(
      "unchanged",
    );
    expect(friendlyCardBackError(new Error("weird 500"))).not.toContain(
      "weird 500",
    );
  });

  it("a failed preview returns the error and never throws", async () => {
    const result = await tryGeneratePreview("owls", () =>
      Promise.reject(new Error("boom")),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("unchanged");
  });

  it("a failed preview leaves the active back unchanged", async () => {
    installFakeIndexedDB();
    await saveCustomBackImage(FAKE_BACK);
    await setActiveBack("custom");
    const result = await tryGeneratePreview("owls", () =>
      Promise.reject(new Error("boom")),
    );
    expect(result.ok).toBe(false);
    expect(await getActiveBack()).toBe("custom");
    expect(await getCustomBackImage()).toBe(FAKE_BACK);
    expect(await backSrc("rider-waite")).toBe(FAKE_BACK);
  });

  it("a successful preview carries the URL and writes nothing", async () => {
    installFakeIndexedDB();
    const result = await tryGeneratePreview("owls", () =>
      Promise.resolve("data:image/png;base64,NEW"),
    );
    expect(result).toEqual({ ok: true, url: "data:image/png;base64,NEW" });
    expect(await getCustomBackImage()).toBeNull();
    expect(await getActiveBack()).toBe("deck");
  });
});

describe("quota image wiring", () => {
  it("generates through the quota app with the image model", () => {
    expect(CARD_BACK_IMAGE_MODEL).toBe("gemini-nano-banana-2.1");
    expect(CARD_BACK_SRC).toContain("getQuotaAI()");
    expect(CARD_BACK_SRC).toContain("ResponseModality.IMAGE");
    expect(CARD_BACK_SRC).toContain("CARD_BACK_IMAGE_MODEL");
    expect(CARD_BACK_SRC).toContain("inlineDataParts()");
    expect(CARD_BACK_SRC).toContain('startsWith("image/")');
    expect(CARD_BACK_SRC).toContain("buildCardBackPrompt(description)");
  });

  it("names no project or key — config flows through quota-app", () => {
    expect(CARD_BACK_SRC).not.toContain("VITE_");
    expect(CARD_BACK_SRC).not.toContain("AIzaSyBhihsAO5SSpV6pZXUv0l3lC_Vpms2VOqw");
    expect(CARD_BACK_SRC).not.toContain("fbailogic26vrt-3063");
    expect(CARD_BACK_SRC).not.toContain("AIzaSyAV9Hxj38fx47fNTs3Sb_prmOuaxmtIvI4");
    expect(CARD_BACK_SRC).not.toContain("fb-ailogic26vrt-3326");
  });
});

describe("shared back resolution in both views", () => {
  it("both back surfaces resolve through backSrc", () => {
    for (const view of [TAROT_SRC, INTERVIEW_SRC]) {
      expect(view).toContain('from "./card-back"');
      expect(view).toContain("backSrc(deck)");
    }
  });

  it("both views keep the deck back as the instant default", () => {
    for (const view of [TAROT_SRC, INTERVIEW_SRC]) {
      expect(view).toContain("backImg.src = backArt(deck)");
    }
  });
});

describe("Settings Card back section", () => {
  it("renders the section with the current back and prompt field", () => {
    expect(SETTINGS_SRC).toContain('id="h-cardback"');
    expect(SETTINGS_SRC).toContain("Card back");
    expect(SETTINGS_SRC).toContain('id="card-back-current"');
    expect(SETTINGS_SRC).toContain('id="card-back-prompt"');
    expect(SETTINGS_SRC).toContain("Describe your card back…");
    expect(SETTINGS_SRC).toContain('id="btn-card-back-generate"');
    expect(SETTINGS_SRC).toContain("backSrc(");
  });

  it("offers use, regenerate, and discard on the preview", () => {
    expect(SETTINGS_SRC).toContain('id="card-back-preview"');
    expect(SETTINGS_SRC).toContain("Use this back");
    expect(SETTINGS_SRC).toContain("Regenerate");
    expect(SETTINGS_SRC).toContain("Discard");
    expect(SETTINGS_SRC).toContain("saveCustomBackImage");
    expect(SETTINGS_SRC).toContain("tryGeneratePreview");
  });

  it("offers revert and delete for a saved custom back", () => {
    expect(SETTINGS_SRC).toContain("Use custom back");
    expect(SETTINGS_SRC).toContain("Use deck back instead");
    expect(SETTINGS_SRC).toContain("Delete custom back");
    expect(SETTINGS_SRC).toContain("setActiveBack");
    expect(SETTINGS_SRC).toContain("deleteCustomBackImage");
  });

  it("shows a busy state and one generation per tap", () => {
    expect(SETTINGS_SRC).toContain("Generating…");
    expect(SETTINGS_SRC).toContain("if (backBusy) return;");
    expect(SETTINGS_SRC).toContain('id="card-back-error"');
  });

  it("styles the thumbnails, field, and preview without overflow", () => {
    expect(STYLE).toContain("#card-back-current");
    expect(STYLE).toContain("#card-back-prompt");
    expect(STYLE).toContain("#card-back-preview");
    expect(STYLE).toContain("aspect-ratio: 5 / 8");
    // No-crop thumbs: contain (never cover) plus an exact-fit sync
    // in the Settings view, so deck and custom backs show complete.
    const current = STYLE.slice(STYLE.indexOf("#card-back-current {"));
    expect(current.slice(0, 300)).toContain("object-fit: contain");
    const preview = STYLE.slice(STYLE.indexOf("#card-back-preview {"));
    expect(preview.slice(0, 300)).toContain("object-fit: contain");
    expect(SETTINGS_SRC).toContain("fitFrameToImage(backCurrent, backCurrent)");
    expect(SETTINGS_SRC).toContain("fitFrameToImage(backPreview, backPreview)");
  });
});
