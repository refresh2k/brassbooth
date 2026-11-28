import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  TTS_CACHE_MAX_BYTES,
  TTS_CACHE_MAX_CLIPS,
  clearTtsCache,
  evictKeys,
  hashText,
  ttsCacheGet,
  ttsCacheKey,
  ttsCachePut,
  type TtsClip,
} from "./tts-cache";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const TTS_SRC = src("tts.ts");
const TAG = "gemini-3.8-flash-tts|Fenrir|en-US";

function clip(over: Partial<TtsClip> & { key: string }): TtsClip {
  return {
    tag: TAG,
    text: over.key,
    wav: new Uint8Array([1, 2, 3]),
    bytes: 3,
    savedAt: 1000,
    ...over,
  };
}

/** Minimal in-memory indexedDB: one keyed store, exposed for tampering. */
function makeIndexedDBStub(): {
  idb: unknown;
  maps: Map<string, Map<string, unknown>>;
} {
  const maps = new Map<string, Map<string, unknown>>();
  const keyPaths = new Map<string, string | undefined>();

  function makeReq<T>(val: T): IDBRequest<T> {
    const req = {
      result: val,
      error: null,
      onsuccess: null,
      onerror: null,
    } as unknown as IDBRequest<T>;
    queueMicrotask(() => {
      req.onsuccess?.(new Event("success"));
    });
    return req;
  }

  const db = {
    objectStoreNames: { contains: (n: string) => maps.has(n) },
    createObjectStore(n: string, opts?: { keyPath?: string }) {
      if (!maps.has(n)) maps.set(n, new Map());
      keyPaths.set(n, opts?.keyPath);
    },
    transaction(_n: string) {
      return {
        objectStore(name: string) {
          const map = maps.get(name)!;
          const kp = keyPaths.get(name);
          return {
            get: (k: string) => makeReq(map.get(k)),
            put: (val: Record<string, unknown>) => {
              const key = String(val[kp!]);
              map.set(key, val);
              return makeReq(key);
            },
            delete: (k: string) => {
              map.delete(k);
              return makeReq(undefined);
            },
            clear: () => {
              map.clear();
              return makeReq(undefined);
            },
            openCursor: () => {
              const entries = [...map.values()];
              let idx = 0;
              const req = {
                result: null,
                error: null,
                onsuccess: null,
                onerror: null,
              } as unknown as IDBRequest<IDBCursorWithValue | null>;
              const advance = (): void => {
                queueMicrotask(() => {
                  if (idx < entries.length) {
                    const value = entries[idx++];
                    (req as unknown as { result: unknown }).result = {
                      value,
                      continue: advance,
                    };
                  } else {
                    (req as unknown as { result: unknown }).result = null;
                  }
                  req.onsuccess?.(new Event("success"));
                });
              };
              advance();
              return req;
            },
          };
        },
      };
    },
    close() {},
  };

  return {
    maps,
    idb: {
      open() {
        const req = {
          result: db,
          error: null,
          onupgradeneeded: null as ((e: Event) => void) | null,
          onsuccess: null as ((e: Event) => void) | null,
          onerror: null as ((e: Event) => void) | null,
        };
        queueMicrotask(() => {
          if (!maps.has("clips")) req.onupgradeneeded?.(new Event("upgradeneeded"));
          req.onsuccess?.(new Event("success"));
        });
        return req;
      },
    },
  };
}

describe("cache keys", () => {
  it("hashes stably and keys distinctly", () => {
    expect(hashText("Step right up!")).toBe(hashText("Step right up!"));
    expect(hashText("Step right up!")).toMatch(/^[0-9a-f]{8}$/);
    expect(hashText("hello")).not.toBe(hashText("goodbye"));
    expect(ttsCacheKey("abc")).toBe(ttsCacheKey("abc"));
    expect(ttsCacheKey("abc")).not.toBe(ttsCacheKey("abd"));
    // The length suffix keeps a text distinct from its own prefix.
    expect(ttsCacheKey("abc")).not.toBe(ttsCacheKey("abcd".slice(0, 3) + "d"));
  });
});

describe("eviction picks", () => {
  it("drops nothing under both caps", () => {
    const clips = [clip({ key: "a" }), clip({ key: "b" })];
    expect(evictKeys(clips)).toEqual([]);
  });

  it("drops oldest-saved past the clip cap", () => {
    const clips = Array.from(
      { length: TTS_CACHE_MAX_CLIPS + 2 },
      (_, i) => clip({ key: `k${String(i).padStart(3, "0")}`, savedAt: 1000 + i }),
    );
    expect(evictKeys(clips)).toEqual(["k000", "k001"]);
  });

  it("drops oldest-saved past the byte cap", () => {
    const big = Math.ceil(TTS_CACHE_MAX_BYTES / 2) + 1;
    const clips = [
      clip({ key: "old", savedAt: 1000, bytes: big }),
      clip({ key: "mid", savedAt: 2000, bytes: big }),
      clip({ key: "new", savedAt: 3000, bytes: big }),
    ];
    expect(evictKeys(clips)).toEqual(["old", "mid"]);
  });

  it("breaks save-time ties by key, deterministically", () => {
    const clips = Array.from(
      { length: TTS_CACHE_MAX_CLIPS + 1 },
      (_, i) => clip({ key: `k${String(i).padStart(3, "0")}`, savedAt: 1000 }),
    );
    expect(evictKeys(clips)).toEqual(["k000"]);
  });
});

describe("headless degrade", () => {
  it("misses and no-ops without IndexedDB, never throwing", async () => {
    expect(typeof indexedDB).toBe("undefined");
    await expect(ttsCacheGet("Step right up!", TAG)).resolves.toBeNull();
    await expect(
      ttsCachePut("Step right up!", TAG, new Uint8Array([1])),
    ).resolves.toBeUndefined();
    await expect(clearTtsCache()).resolves.toBeUndefined();
  });
});

describe("save and replay", () => {
  const stub = makeIndexedDBStub();
  const realDateNow = Date.now;

  afterEach(() => {
    vi.unstubAllGlobals();
    Date.now = realDateNow;
  });

  function useStub(): Map<string, Map<string, unknown>> {
    vi.stubGlobal("indexedDB", stub.idb);
    return stub.maps;
  }

  it("replays saved bytes for the same text and tag", async () => {
    useStub();
    const wav = new Uint8Array([10, 20, 30, 40]);
    await ttsCachePut("Step right up!", TAG, wav);
    const hit = await ttsCacheGet("Step right up!", TAG);
    expect(hit).not.toBeNull();
    expect(Array.from(hit!)).toEqual([10, 20, 30, 40]);
  });

  it("misses on unknown text and on a changed voice tag", async () => {
    useStub();
    await ttsCachePut("Hear the fortune!", TAG, new Uint8Array([5, 6]));
    await expect(ttsCacheGet("Never saved", TAG)).resolves.toBeNull();
    await expect(
      ttsCacheGet("Hear the fortune!", "other-model|Other|en-US"),
    ).resolves.toBeNull();
  });

  it("never voices a record whose text drifts from its key", async () => {
    const maps = useStub();
    await ttsCachePut("True words", TAG, new Uint8Array([7, 8]));
    // Forged record under the true key: the text check must refuse it.
    const rec = maps.get("clips")!.get(ttsCacheKey("True words")) as TtsClip;
    rec.text = "Forged words";
    await expect(ttsCacheGet("True words", TAG)).resolves.toBeNull();
  });

  it("copies bytes both ways, so playback can't corrupt the store", async () => {
    useStub();
    const wav = new Uint8Array([1, 2, 3]);
    await ttsCachePut("Copy me", TAG, wav);
    wav[0] = 99;
    const hit = await ttsCacheGet("Copy me", TAG);
    expect(Array.from(hit!)).toEqual([1, 2, 3]);
    hit![1] = 99;
    const again = await ttsCacheGet("Copy me", TAG);
    expect(Array.from(again!)).toEqual([1, 2, 3]);
  });

  it("evicts the oldest clip past the cap, then clears all", async () => {
    useStub();
    let now = 5000;
    Date.now = (): number => now++;
    const texts = Array.from(
      { length: TTS_CACHE_MAX_CLIPS + 1 },
      (_, i) => `evict-fortune-${i}`,
    );
    for (const t of texts) {
      await ttsCachePut(t, TAG, new Uint8Array([1]));
    }
    // The first-saved clip is gone; the rest replay.
    await expect(ttsCacheGet(texts[0], TAG)).resolves.toBeNull();
    await expect(ttsCacheGet(texts[texts.length - 1], TAG)).resolves.not.toBeNull();
    await clearTtsCache();
    await expect(ttsCacheGet(texts[texts.length - 1], TAG)).resolves.toBeNull();
  });
});

describe("every play site saves and replays", () => {
  it("speakText replays saved clips and saves fresh ones", () => {
    const fn = TTS_SRC.slice(TTS_SRC.indexOf("export async function speakText"));
    expect(fn).toContain("ttsCacheGet(text, ttsTag())");
    expect(fn).toContain("ttsCachePut(text, ttsTag(), wav)");
    // The save lands before any liveness gate: even abandoned audio
    // never costs quota twice.
    expect(
      fn.indexOf("ttsCachePut(text, ttsTag(), wav)"),
    ).toBeLessThan(fn.indexOf("await playWav(wav)"));
  });

  it("prewarmTts warms and saves through the same cache", () => {
    const prewarm = TTS_SRC.slice(TTS_SRC.indexOf("export async function prewarmTts"));
    const body = prewarm.slice(0, prewarm.indexOf("export function stopSpeech"));
    expect(body).toContain("ttsCacheGet(text, ttsTag())");
    expect(body).toContain("ttsCachePut(text, ttsTag(), wav)");
  });

  it("full booth reset wipes saved voice clips", () => {
    expect(src("settings-view.ts")).toContain("clearTtsCache()");
  });
});
