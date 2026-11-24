import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getOracle, setOracle } from "./oracle";
import { getPrefs, savePrefs } from "./store";
import { getTheme, setTheme } from "./theme";
import { NORMAL_VOICE, voiceFor } from "./voice";

// First-run defaults: a fresh device (empty storage) resolves to
// Witchy / crystal ball / Normal voice / cloud on. Any stored value
// always wins, so existing users see zero change.

function stubStorage(initial: Record<string, string> = {}): void {
  const data = new Map(Object.entries(initial));
  const stub = {
    getItem: (k: string): string | null => data.get(k) ?? null,
    setItem: (k: string, v: string): void => {
      data.set(k, v);
    },
    removeItem: (k: string): void => {
      data.delete(k);
    },
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: stub,
    writable: true,
    configurable: true,
  });
}

// Minimal fake IndexedDB implementing exactly the surface store.ts
// uses (open, transaction, get/put/delete). Same shape as the fake
// in card-back.test.ts.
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
        const req = (result: unknown): FakeRequest => {
          const r: FakeRequest = {
            result,
            error: null,
            onsuccess: null,
            onerror: null,
            onupgradeneeded: null,
          };
          queueMicrotask(() => r.onsuccess?.());
          return r;
        };
        return {
          get: (k: string) => req(store.has(k) ? store.get(k) : undefined),
          put: (v: unknown, k: string) => {
            store.set(k, v);
            return req(undefined);
          },
          delete: (k: string) => {
            store.delete(k);
            return req(undefined);
          },
        };
      },
    }),
    close: () => {},
  };
  vi.stubGlobal("indexedDB", {
    open: () => {
      const openReq: FakeRequest = {
        result: db,
        error: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        openReq.onupgradeneeded?.();
        openReq.onsuccess?.();
      });
      return openReq;
    },
  });
}

beforeEach(() => {
  installFakeIndexedDB();
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "localStorage");
  vi.unstubAllGlobals();
});

describe("first-run defaults", () => {
  it("resolves the Witchy theme on a fresh device", () => {
    expect(getTheme()).toBe("witchy");
  });

  it("resolves the crystal ball oracle on a fresh device", () => {
    expect(getOracle()).toBe("crystal");
  });

  it("resolves Normal voice and cloud on with no stored prefs", async () => {
    const prefs = await getPrefs();
    expect(prefs.roast).toBe(false);
    expect(prefs.localOnly).toBe(false);
    expect(voiceFor(prefs.roast)).toBe(NORMAL_VOICE);
  });

  it("lets a stored theme override the default", () => {
    stubStorage();
    setTheme("brassworks");
    expect(getTheme()).toBe("brassworks");
    setTheme("classic");
    expect(getTheme()).toBe("classic");
  });

  it("lets a stored oracle override the default", () => {
    stubStorage();
    setOracle("ouija");
    expect(getOracle()).toBe("ouija");
    setOracle("brassmaster");
    expect(getOracle()).toBe("brassmaster");
  });

  it("lets stored prefs override every default", async () => {
    await savePrefs({ localOnly: true, roast: true, ttsMuted: true });
    const prefs = await getPrefs();
    expect(prefs).toEqual({ localOnly: true, roast: true, ttsMuted: true });
  });
});
