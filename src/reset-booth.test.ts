import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDayDraw, saveDayDraw } from "./data/runes";
import { getDeck, setDeck } from "./decks";
import { getOracle, setOracle } from "./oracle";
import { getDeviceId } from "./readings";
import { resetBoothData, resetInterviewData } from "./settings-view";
import {
  addTurn,
  getBirthData,
  getBirthMoment,
  getCustomBackImage,
  getDiaryEntries,
  getPrefs,
  getSummary,
  getTurns,
  saveBirthData,
  saveBirthMoment,
  saveCustomBackImage,
  saveDiaryEntry,
  savePrefs,
  saveSummary,
} from "./store";
import { getTarotState, saveTarotState } from "./tarot-state";
import { getTheme, setTheme } from "./theme";

function makeLocalStorageStub(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    key(i: number) {
      return [...map.keys()][i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
  };
}

function makeIndexedDBStub() {
  const stores = new Map<string, Map<string, unknown>>();
  const keyPaths = new Map<string, string | undefined>();

  function makeReq<T>(val: T): IDBRequest<T> {
    const req = { result: val, error: null, onsuccess: null, onerror: null } as unknown as IDBRequest<T>;
    queueMicrotask(() => {
      req.onsuccess?.(new Event("success"));
    });
    return req;
  }

  return {
    open() {
      const db = {
        objectStoreNames: {
          contains: (name: string) => stores.has(name),
        },
        createObjectStore(name: string, opts?: { keyPath?: string }) {
          if (!stores.has(name)) stores.set(name, new Map());
          keyPaths.set(name, opts?.keyPath);
        },
        transaction(names: string | string[]) {
          const list = Array.isArray(names) ? names : [names];
          const tx = {
            oncomplete: null as ((e: Event) => void) | null,
            onerror: null as ((e: Event) => void) | null,
            error: null,
            objectStore(name: string) {
              if (!list.includes(name)) throw new Error(`store ${name} not in tx`);
              const map = stores.get(name)!;
              const kp = keyPaths.get(name);
              return {
                get(k: string) {
                  return makeReq(map.get(k));
                },
                put(val: Record<string, unknown>, k?: string) {
                  const key = kp ? String(val[kp]) : String(k);
                  map.set(key, val);
                  return makeReq(key);
                },
                delete(k: string) {
                  map.delete(k);
                  return makeReq(undefined);
                },
                clear() {
                  map.clear();
                  return makeReq(undefined);
                },
                openCursor() {
                  const entries = [...map.values()];
                  let idx = 0;
                  const req = { result: null, error: null, onsuccess: null, onerror: null } as unknown as IDBRequest<IDBCursorWithValue | null>;
                  const advance = () => {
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
          queueMicrotask(() => {
            tx.oncomplete?.(new Event("complete"));
          });
          return tx;
        },
        close() {
          // noop
        },
      };
      const req = {
        result: db,
        error: null,
        onupgradeneeded: null as ((e: Event) => void) | null,
        onsuccess: null as ((e: Event) => void) | null,
        onerror: null as ((e: Event) => void) | null,
      };
      queueMicrotask(() => {
        if (stores.size === 0) req.onupgradeneeded?.(new Event("upgradeneeded"));
        req.onsuccess?.(new Event("success"));
      });
      return req;
    },
  };
}

describe("resetBoothData", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", makeLocalStorageStub());
    vi.stubGlobal("indexedDB", makeIndexedDBStub());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears all IndexedDB stores and all localStorage data (including readings, runes, tarot, diary, prefs)", async () => {
    await saveBirthMoment({ dateISO: "1990-06-15", timeHHMM: "12:00", confirmedAt: 1 });
    await saveBirthData({
      dateISO: "1990-06-15",
      timeHHMM: "12:00",
      utcISO: "1990-06-15T17:00:00Z",
      offsetHours: -5,
      latitude: 30.3,
      longitude: -92.0,
      placeLabel: "Carencro, LA",
    });
    await addTurn({ id: "t1", role: "answer", text: "hello", ts: 1 });
    await saveSummary({ text: "- summary", status: "approved", diaryEntriesIncluded: 1, updatedAt: 1 });
    await saveDiaryEntry({ dateISO: "2026-11-25", text: "good day", mood: "calm", updatedAt: 1 });
    await savePrefs({ localOnly: true, roast: true, ttsMuted: true });
    await saveCustomBackImage("data:image/png;base64,AAA");

    const oldDeviceId = getDeviceId();
    saveDayDraw({ dateISO: "2026-11-25", runeId: "fehu", crystalId: "amethyst" });
    saveTarotState({
      date: "2026-11-25",
      deck: "brassworks",
      cards: [
        { id: "fool", reversed: false },
        { id: "magician", reversed: true },
        { id: "sun", reversed: false },
      ],
      revealed: [0, 1, 2],
      reading: { text: "A reading.", model: "gemini" },
    });
    setTheme("classic");
    setDeck("brassworks");
    setOracle("brassmaster");

    await resetBoothData();

    expect(await getBirthMoment()).toBeNull();
    expect(await getBirthData()).toBeNull();
    expect(await getTurns()).toEqual([]);
    expect(await getSummary()).toBeNull();
    expect(await getDiaryEntries()).toEqual([]);
    expect(await getCustomBackImage()).toBeNull();
    expect(await getPrefs()).toEqual({ localOnly: false, roast: false, ttsMuted: false });

    expect(getDayDraw("2026-11-25")).toBeNull();
    expect(getTarotState("2026-11-25")).toBeNull();
    expect(getTheme()).toBe("witchy");
    expect(getDeck()).toBe("burlesque");
    expect(getOracle()).toBe("crystal");
    expect(localStorage.length).toBe(0);
    expect(getDeviceId()).not.toBe(oldDeviceId);
  });
});

describe("resetInterviewData", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", makeLocalStorageStub());
    vi.stubGlobal("indexedDB", makeIndexedDBStub());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears only the interview turns and summary, leaving the rest of the booth alone", async () => {
    await saveBirthMoment({ dateISO: "1990-06-15", timeHHMM: "12:00", confirmedAt: 1 });
    await saveBirthData({
      dateISO: "1990-06-15",
      timeHHMM: "12:00",
      utcISO: "1990-06-15T17:00:00Z",
      offsetHours: -5,
      latitude: 30.3,
      longitude: -92.0,
      placeLabel: "Carencro, LA",
    });
    await addTurn({ id: "t1", role: "question", text: "What's been on your mind?", ts: 1 });
    await addTurn({ id: "t2", role: "answer", text: "hello", ts: 2 });
    await saveSummary({ text: "- summary", status: "approved", diaryEntriesIncluded: 1, updatedAt: 1 });
    await saveDiaryEntry({ dateISO: "2026-11-25", text: "good day", mood: "calm", updatedAt: 1 });
    await savePrefs({ localOnly: true, roast: true, ttsMuted: true });
    await saveCustomBackImage("data:image/png;base64,AAA");

    const oldDeviceId = getDeviceId();
    saveDayDraw({ dateISO: "2026-11-25", runeId: "fehu", crystalId: "amethyst" });
    saveTarotState({
      date: "2026-11-25",
      deck: "brassworks",
      cards: [
        { id: "major-0", reversed: false },
        { id: "major-1", reversed: true },
        { id: "major-2", reversed: false },
      ],
      revealed: [0, 1, 2],
      reading: { text: "A reading.", model: "gemini" },
    });
    setTheme("classic");
    setDeck("brassworks");
    setOracle("brassmaster");

    await resetInterviewData();

    // Gone: the interview thread and the summary built from it.
    expect(await getTurns()).toEqual([]);
    expect(await getSummary()).toBeNull();

    // Untouched: birth records, diary, prefs, card back, draws, and settings.
    expect(await getBirthMoment()).not.toBeNull();
    expect(await getBirthData()).not.toBeNull();
    expect(await getDiaryEntries()).toHaveLength(1);
    expect(await getPrefs()).toEqual({ localOnly: true, roast: true, ttsMuted: true });
    expect(await getCustomBackImage()).toBe("data:image/png;base64,AAA");
    expect(getDayDraw("2026-11-25")).not.toBeNull();
    expect(getTarotState("2026-11-25")).not.toBeNull();
    expect(getTheme()).toBe("classic");
    expect(getDeck()).toBe("brassworks");
    expect(getOracle()).toBe("brassmaster");
    expect(getDeviceId()).toBe(oldDeviceId);
  });
});
