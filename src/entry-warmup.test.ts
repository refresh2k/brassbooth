import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __setCloudFetchForTests,
  __setCloudTimeoutForTests,
} from "./cloud";
import { DECK, drawCards } from "./deck";
import {
  awaitTarotWarmup,
  isSameDeal,
  startEntryWarmup,
  startTarotPregeneration,
  __resetEntryWarmupForTests,
} from "./entry-warmup";
import { askNano, askNanoStrict } from "./nano-chat";
import {
  getDeviceId,
  listReadings,
  saveReading,
  type Reading,
} from "./readings";
import { addTurn, getSummary, savePrefs, saveSummary } from "./store";
import {
  cardsFromState,
  getTarotState,
  saveTarotState,
  todayISO,
  type TarotSpreadState,
} from "./tarot-state";
import { prewarmTts } from "./tts";

vi.mock("./nano-chat", async (importOriginal) => {
  const orig = await importOriginal<typeof import("./nano-chat")>();
  return { ...orig, askNano: vi.fn(), askNanoStrict: vi.fn() };
});

vi.mock("./readings", async (importOriginal) => {
  const orig = await importOriginal<typeof import("./readings")>();
  return { ...orig, saveReading: vi.fn(), listReadings: vi.fn() };
});

vi.mock("./tts", async (importOriginal) => {
  const orig = await importOriginal<typeof import("./tts")>();
  return { ...orig, prewarmTts: vi.fn() };
});

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const MAIN = src("main.ts");
const INTERVIEW_VIEW = src("interview-view.ts");
const TAROT_VIEW = src("tarot-view.ts");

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

interface CloudCall {
  modelId: string;
  input: string;
}

let cloudCalls: CloudCall[];
let warnSpy: { mockRestore: () => void };
let turnSeq = 0;

beforeEach(() => {
  vi.stubGlobal("localStorage", makeLocalStorageStub());
  vi.stubGlobal("indexedDB", makeIndexedDBStub());
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  __resetEntryWarmupForTests();
  vi.clearAllMocks();
  vi.mocked(askNano).mockResolvedValue({
    text: "- Warmed draft.",
    inferenceSource: "on_device",
  });
  vi.mocked(askNanoStrict).mockResolvedValue({
    text: "- Warmed draft.",
    inferenceSource: "on_device",
  });
  vi.mocked(listReadings).mockResolvedValue([]);
  vi.mocked(saveReading).mockResolvedValue("mock-reading-id");
  vi.mocked(prewarmTts).mockResolvedValue(true);
  cloudCalls = [];
  __setCloudFetchForTests(async (modelId, input) => {
    cloudCalls.push({ modelId, input });
    return {
      text: "A warmed reading for the test.",
      inferenceSource: "in_cloud",
      model: modelId,
    };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  warnSpy.mockRestore();
  __setCloudFetchForTests(null);
  __setCloudTimeoutForTests(null);
  __resetEntryWarmupForTests();
});

async function answerOpen(
  text = "Lately I feel stretched thin.",
): Promise<void> {
  turnSeq += 1;
  await addTurn({
    id: `open-${turnSeq}`,
    role: "answer",
    text,
    step: "open",
    ts: Date.now() + turnSeq,
  });
}

function customSpread(over: Partial<TarotSpreadState> = {}): TarotSpreadState {
  return {
    date: todayISO(),
    deck: "brassworks",
    cards: [
      { id: DECK[0].id, reversed: true },
      { id: DECK[10].id, reversed: false },
      { id: DECK[20].id, reversed: true },
    ],
    revealed: [1],
    reading: null,
    ...over,
  };
}

function tarotInputs(): string[] {
  return cloudCalls
    .filter((c) => c.input.includes("past/present/future"))
    .map((c) => c.input);
}

function horoscopeInputs(): string[] {
  return cloudCalls
    .filter((c) => c.input.includes("daily horoscope"))
    .map((c) => c.input);
}

function savedTypes(): string[] {
  return vi
    .mocked(saveReading)
    .mock.calls.map((c) => (c[0] as { type: string }).type);
}

describe("entry warm-up: summary draft", () => {
  it("generates and saves a draft when answers exist and none is saved", async () => {
    await answerOpen("Lately I feel stretched thin.");
    await startEntryWarmup();
    const saved = await getSummary();
    expect(saved?.status).toBe("draft");
    expect(saved?.text).toBe("- Warmed draft.");
    expect(vi.mocked(askNano)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(askNanoStrict)).not.toHaveBeenCalled();
    // The warmed input carries the interview words.
    const input = vi.mocked(askNano).mock.calls[0][0] as string;
    expect(input).toContain("Lately I feel stretched thin.");
  });

  it("uses strict on-device generation when cloud mode is off", async () => {
    await savePrefs({ localOnly: true, roast: false, ttsMuted: false });
    await answerOpen();
    await startEntryWarmup();
    expect(vi.mocked(askNanoStrict)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(askNano)).not.toHaveBeenCalled();
    expect((await getSummary())?.status).toBe("draft");
  });

  it("never clobbers a saved draft or approval", async () => {
    await answerOpen();
    await saveSummary({
      text: "- Mine, hands off.",
      status: "draft",
      diaryEntriesIncluded: 0,
      updatedAt: 1,
    });
    await startEntryWarmup();
    expect((await getSummary())?.text).toBe("- Mine, hands off.");
    expect(vi.mocked(askNano)).not.toHaveBeenCalled();
    expect(vi.mocked(askNanoStrict)).not.toHaveBeenCalled();
  });

  it("skips silently with no open answers", async () => {
    await startEntryWarmup();
    expect(await getSummary()).toBeNull();
    expect(vi.mocked(askNano)).not.toHaveBeenCalled();
    expect(vi.mocked(askNanoStrict)).not.toHaveBeenCalled();
  });
});

describe("entry warm-up: tarot reading", () => {
  it("deals the seeded daily spread and saves the warmed reading", async () => {
    await startEntryWarmup();
    expect(tarotInputs()).toHaveLength(1);
    const state = getTarotState(todayISO())!;
    expect(state).not.toBeNull();
    const expected = drawCards(`${getDeviceId()}:${todayISO()}`, 3);
    expect(state.cards).toEqual(
      expected.map((c) => ({ id: c.id, reversed: c.reversed })),
    );
    expect(state.revealed).toEqual([0, 1, 2]);
    expect(state.reading).toEqual({
      text: "A warmed reading for the test.",
      model: "cloud",
    });
    expect(savedTypes()).toEqual(["tarot"]);
    const saved = vi.mocked(saveReading).mock.calls[0][0] as {
      title: string;
      meta: Record<string, string>;
    };
    expect(saved.title).toContain(`Tarot ${todayISO()}:`);
    expect(saved.meta.cards).toContain(expected[0].id);
  });

  it("reuses the interview's picked cards and completes the reveal", async () => {
    saveTarotState(customSpread());
    await startEntryWarmup();
    expect(tarotInputs()).toHaveLength(1);
    expect(tarotInputs()[0]).toContain(DECK[0].name);
    expect(tarotInputs()[0]).toContain(DECK[10].name);
    const state = getTarotState(todayISO())!;
    expect(state.cards.map((c) => c.id)).toEqual([
      DECK[0].id,
      DECK[10].id,
      DECK[20].id,
    ]);
    expect(state.revealed).toEqual([0, 1, 2]);
    // The restored spread keeps its deck.
    expect(state.deck).toBe("brassworks");
    expect(state.reading?.text).toBe("A warmed reading for the test.");
  });

  it("skips cloud work when a reading is already stored", async () => {
    saveTarotState(
      customSpread({
        revealed: [0, 1, 2],
        reading: { text: "Already here.", model: "cloud" },
      }),
    );
    await startEntryWarmup();
    expect(cloudCalls).toHaveLength(0);
    expect(vi.mocked(saveReading)).not.toHaveBeenCalled();
    expect(getTarotState(todayISO())?.reading?.text).toBe("Already here.");
  });

  it("deals the spread but skips cloud when cloud mode is off", async () => {
    await savePrefs({ localOnly: true, roast: false, ttsMuted: false });
    await startEntryWarmup();
    expect(cloudCalls).toHaveLength(0);
    const state = getTarotState(todayISO())!;
    expect(state.revealed).toEqual([0, 1, 2]);
    expect(state.reading).toBeNull();
  });

  it("drops the result when the deal changed mid-flight", async () => {
    saveTarotState(customSpread({ revealed: [0, 1, 2] }));
    let release!: (v: {
      text: string;
      inferenceSource: string;
      model: string;
    }) => void;
    let started = false;
    __setCloudFetchForTests(() => {
      started = true;
      return new Promise((res) => {
        release = res;
      });
    });
    const run = startEntryWarmup();
    for (let i = 0; i < 200 && !started; i++) {
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(started).toBe(true);
    // A shuffle lands while the warm-up's call is in flight.
    const fresh = customSpread({
      cards: [
        { id: DECK[5].id, reversed: false },
        { id: DECK[6].id, reversed: false },
        { id: DECK[7].id, reversed: false },
      ],
      revealed: [],
    });
    saveTarotState(fresh);
    release({
      text: "Stale reading.",
      inferenceSource: "in_cloud",
      model: "m",
    });
    await run;
    expect(getTarotState(todayISO())?.cards).toEqual(fresh.cards);
    expect(getTarotState(todayISO())?.reading).toBeNull();
    expect(vi.mocked(saveReading)).not.toHaveBeenCalled();
  });

  it("an approved summary rides the tarot prompt", async () => {
    await saveSummary({
      text: "- Steady and kind.",
      status: "approved",
      diaryEntriesIncluded: 0,
      updatedAt: 1,
    });
    await startEntryWarmup();
    expect(tarotInputs()).toHaveLength(1);
    expect(tarotInputs()[0]).toContain("- Steady and kind.");
  });

  it("a draft never reaches the tarot prompt", async () => {
    await answerOpen();
    await startEntryWarmup();
    expect((await getSummary())?.status).toBe("draft");
    expect(tarotInputs()).toHaveLength(1);
    expect(tarotInputs()[0]).not.toContain("- Warmed draft.");
  });
});

describe("entry warm-up: today's reading", () => {
  it("waits for approval: a draft never reaches the cloud", async () => {
    await saveSummary({
      text: "- Awaiting review.",
      status: "draft",
      diaryEntriesIncluded: 0,
      updatedAt: 1,
    });
    await startEntryWarmup();
    expect(horoscopeInputs()).toHaveLength(0);
    expect(savedTypes()).not.toContain("horoscope");
    // The tarot reading still warms — unprofiled, with its voice.
    expect(tarotInputs()).toHaveLength(1);
    expect(tarotInputs()[0]).not.toContain("- Awaiting review.");
    expect(vi.mocked(prewarmTts)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(prewarmTts).mock.calls[0][0]).toBe(
      "A warmed reading for the test.",
    );
  });

  it("generates and voices today's reading once approved", async () => {
    await saveSummary({
      text: "- Steady and kind.",
      status: "approved",
      diaryEntriesIncluded: 0,
      updatedAt: 1,
    });
    __setCloudFetchForTests(async (modelId, input) => {
      cloudCalls.push({ modelId, input });
      const tarot = input.includes("past/present/future");
      return {
        text: tarot ? "Tarot warmed." : "Horoscope warmed.",
        inferenceSource: "in_cloud",
        model: modelId,
      };
    });
    await startEntryWarmup();
    expect(horoscopeInputs()).toHaveLength(1);
    expect(horoscopeInputs()[0]).toContain("- Steady and kind.");
    expect(savedTypes()).toContain("horoscope");
    const saved = vi
      .mocked(saveReading)
      .mock.calls.map((c) => c[0] as { type: string; text: string })
      .find((c) => c.type === "horoscope")!;
    expect(saved.text).toBe("Horoscope warmed.");
    // Both plates pre-synthesize their voice — never played here.
    expect(vi.mocked(prewarmTts)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(prewarmTts).mock.calls[0][0]).toBe("Tarot warmed.");
    expect(vi.mocked(prewarmTts).mock.calls[1][0]).toBe("Horoscope warmed.");
    // Approval itself is untouched.
    expect((await getSummary())?.text).toBe("- Steady and kind.");
  });

  it("re-serves without regenerating when today's reading is saved", async () => {
    await saveSummary({
      text: "- Steady and kind.",
      status: "approved",
      diaryEntriesIncluded: 0,
      updatedAt: 1,
    });
    const todays: Reading = {
      id: "r1",
      type: "horoscope",
      title: "Horoscope",
      text: "This morning's reading.",
      model: "cloud",
      inferenceSource: "in_cloud",
      meta: {},
      createdAtMillis: Date.now(),
    };
    vi.mocked(listReadings).mockResolvedValue([todays]);
    await startEntryWarmup();
    expect(horoscopeInputs()).toHaveLength(0);
    expect(savedTypes()).not.toContain("horoscope");
    // The tarot spread still warms normally, voice included.
    expect(tarotInputs()).toHaveLength(1);
    expect(vi.mocked(prewarmTts)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(prewarmTts).mock.calls[0][0]).toBe(
      "A warmed reading for the test.",
    );
  });

  it("skips today's reading when cloud mode is off", async () => {
    await savePrefs({ localOnly: true, roast: false, ttsMuted: false });
    await saveSummary({
      text: "- Steady and kind.",
      status: "approved",
      diaryEntriesIncluded: 0,
      updatedAt: 1,
    });
    await startEntryWarmup();
    expect(horoscopeInputs()).toHaveLength(0);
    expect(vi.mocked(prewarmTts)).not.toHaveBeenCalled();
  });
});

describe("entry warm-up: pipeline", () => {
  it("concurrent starts share one run", async () => {
    let release!: (v: {
      text: string;
      inferenceSource: string;
      model: string;
    }) => void;
    let started = false;
    __setCloudFetchForTests((modelId, input) => {
      started = true;
      cloudCalls.push({ modelId, input });
      return new Promise((res) => {
        release = res;
      });
    });
    const first = startEntryWarmup();
    const second = startEntryWarmup();
    expect(second).toBe(first);
    for (let i = 0; i < 200 && !started; i++) {
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(started).toBe(true);
    release({
      text: "Shared run.",
      inferenceSource: "in_cloud",
      model: "m",
    });
    await first;
    await second;
    expect(cloudCalls).toHaveLength(1);
  });

  it("never rejects: failures just leave the tabs to generate", async () => {
    await answerOpen();
    vi.mocked(askNano).mockRejectedValueOnce(new Error("nano down"));
    __setCloudFetchForTests(async () => {
      throw new Error("cloud down");
    });
    await expect(startEntryWarmup()).resolves.toBeUndefined();
    expect(await getSummary()).toBeNull();
    // The spread is dealt (local) even though its reading failed.
    expect(getTarotState(todayISO())?.revealed).toEqual([0, 1, 2]);
    expect(getTarotState(todayISO())?.reading).toBeNull();
  });

  it("awaitTarotWarmup hands the Tarot page its warmed reading", async () => {
    saveTarotState(customSpread({ revealed: [0, 1, 2] }));
    let release!: (v: {
      text: string;
      inferenceSource: string;
      model: string;
    }) => void;
    let started = false;
    __setCloudFetchForTests(() => {
      started = true;
      return new Promise((res) => {
        release = res;
      });
    });
    const run = startEntryWarmup();
    for (let i = 0; i < 200 && !started; i++) {
      await new Promise((r) => setTimeout(r, 5));
    }
    const pickup = awaitTarotWarmup();
    release({
      text: "Warmed just in time.",
      inferenceSource: "in_cloud",
      model: "m",
    });
    await expect(pickup).resolves.toMatchObject({
      reading: { text: "Warmed just in time.", model: "cloud" },
    });
    await run;
  });

  it("awaitTarotWarmup resolves immediately with no run in flight", async () => {
    expect(await awaitTarotWarmup()).toBeNull();
    saveTarotState(
      customSpread({
        revealed: [0, 1, 2],
        reading: { text: "R.", model: "m" },
      }),
    );
    await expect(awaitTarotWarmup()).resolves.toMatchObject({
      reading: { text: "R." },
    });
  });
});

describe("isSameDeal", () => {
  it("matches the dealt cards exactly, flag for flag", () => {
    const cards = drawCards("seed-1", 3);
    const state: TarotSpreadState = {
      date: "2026-11-28",
      deck: "brassworks",
      cards: cards.map((c) => ({ id: c.id, reversed: c.reversed })),
      revealed: [0, 1, 2],
      reading: null,
    };
    expect(isSameDeal(state, cards)).toBe(true);
    expect(isSameDeal(null, cards)).toBe(false);
    expect(
      isSameDeal(
        {
          ...state,
          cards: [
            { id: "bogus", reversed: false },
            state.cards[1],
            state.cards[2],
          ],
        },
        cards,
      ),
    ).toBe(false);
    expect(
      isSameDeal(
        {
          ...state,
          cards: state.cards.map((c, i) =>
            i === 0 ? { ...c, reversed: !c.reversed } : c,
          ),
        },
        cards,
      ),
    ).toBe(false);
    expect(
      isSameDeal({ ...state, cards: state.cards.slice(0, 2) }, cards),
    ).toBe(false);
  });
});

describe("enter booth landing", () => {
  it("lands on Tarot with background pre-generation running", () => {
    const enterBooth = MAIN.slice(
      MAIN.indexOf("function enterBooth"),
      MAIN.indexOf("function render():"),
    );
    expect(enterBooth).toContain('goTo("#/tarot")');
    expect(enterBooth).toContain("startEntryWarmup");
    expect(enterBooth).not.toContain("#/today");
  });

  it("re-entering from the interview lands the same way", () => {
    expect(MAIN).toContain('void startEntryWarmup();\n        goTo("#/tarot");');
  });

  it("boot and approval landings still go to Today", () => {
    expect(MAIN).toContain('goTo("#/today")');
  });

  it("every interview exit warms and lands on Tarot", () => {
    const at = INTERVIEW_VIEW.indexOf("function enterBooth");
    const exit = INTERVIEW_VIEW.slice(at, at + 500);
    expect(exit).toContain("startEntryWarmup");
    expect(exit).toContain('window.location.hash = "#/tarot"');
    expect(exit).not.toContain("#/today");
  });
});

describe("tarot silent warm-up pickup", () => {
  it("awaits the warmed reading before the restore retry", () => {
    const restoring = TAROT_VIEW.slice(TAROT_VIEW.indexOf("if (restoring) {"));
    expect(restoring).toContain("awaitTarotWarmup()");
    expect(restoring.indexOf("awaitTarotWarmup()")).toBeLessThan(
      restoring.indexOf("void interpret();"),
    );
  });

  it("renders a warmed reading with no loading line", () => {
    const restoring = TAROT_VIEW.slice(TAROT_VIEW.indexOf("if (restoring) {"));
    const pickup = restoring.slice(restoring.indexOf("void (async () => {"));
    expect(pickup).toContain("tarotText.textContent = warmed.reading.text");
    const beforeRetry = pickup.slice(0, pickup.indexOf("void interpret();"));
    expect(beforeRetry).not.toContain("Reading the cards…");
  });

  it("a shuffled-away deal never takes the warmed reading", () => {
    const restoring = TAROT_VIEW.slice(TAROT_VIEW.indexOf("if (restoring) {"));
    expect(restoring).toContain("warmed && sameDeal && warmed.reading");
  });
});

describe("tarot voice warm-up", () => {
  it("a fresh entry warming pre-synthesizes the tarot voice", async () => {
    await startEntryWarmup();
    expect(tarotInputs()).toHaveLength(1);
    expect(vi.mocked(prewarmTts)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(prewarmTts).mock.calls[0][0]).toBe(
      "A warmed reading for the test.",
    );
  });

  it("a stored reading warms its voice with no regeneration", async () => {
    saveTarotState(
      customSpread({
        revealed: [0, 1, 2],
        reading: { text: "Already here.", model: "cloud" },
      }),
    );
    await startEntryWarmup();
    expect(cloudCalls).toHaveLength(0);
    expect(vi.mocked(saveReading)).not.toHaveBeenCalled();
    expect(vi.mocked(prewarmTts)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(prewarmTts).mock.calls[0][0]).toBe("Already here.");
  });

  it("no voice when cloud mode is off", async () => {
    await savePrefs({ localOnly: true, roast: false, ttsMuted: false });
    await startEntryWarmup();
    expect(vi.mocked(prewarmTts)).not.toHaveBeenCalled();
    expect(getTarotState(todayISO())?.reading).toBeNull();
  });
});

describe("startTarotPregeneration", () => {
  function dealtCards() {
    saveTarotState(customSpread({ revealed: [0] }));
    return cardsFromState(getTarotState(todayISO())!)!;
  }

  it("generates text and voice for the flipped cards", async () => {
    const cards = dealtCards();
    await startTarotPregeneration(cards);
    expect(tarotInputs()).toHaveLength(1);
    expect(tarotInputs()[0]).toContain(DECK[0].name);
    const state = getTarotState(todayISO())!;
    expect(state.reading).toEqual({
      text: "A warmed reading for the test.",
      model: "cloud",
    });
    // The ritual is untouched: reveals stay exactly as flipped.
    expect(state.revealed).toEqual([0]);
    expect(vi.mocked(prewarmTts)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(prewarmTts).mock.calls[0][0]).toBe(
      "A warmed reading for the test.",
    );
    expect(savedTypes()).toEqual(["tarot"]);
  });

  it("concurrent triggers share one cloud call", async () => {
    const cards = dealtCards();
    let release!: (v: {
      text: string;
      inferenceSource: string;
      model: string;
    }) => void;
    let started = false;
    __setCloudFetchForTests((modelId, input) => {
      started = true;
      cloudCalls.push({ modelId, input });
      return new Promise((res) => {
        release = res;
      });
    });
    const first = startTarotPregeneration(cards);
    const second = startTarotPregeneration(cards);
    expect(second).toBe(first);
    for (let i = 0; i < 200 && !started; i++) {
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(started).toBe(true);
    release({
      text: "Shared reading.",
      inferenceSource: "in_cloud",
      model: "m",
    });
    await first;
    await second;
    expect(cloudCalls).toHaveLength(1);
    expect(getTarotState(todayISO())?.reading?.text).toBe("Shared reading.");
  });

  it("entry warm-up shares the interview's in-flight generation", async () => {
    const cards = dealtCards();
    let release!: (v: {
      text: string;
      inferenceSource: string;
      model: string;
    }) => void;
    let started = false;
    __setCloudFetchForTests((modelId, input) => {
      started = true;
      cloudCalls.push({ modelId, input });
      return new Promise((res) => {
        release = res;
      });
    });
    const flip = startTarotPregeneration(cards);
    for (let i = 0; i < 200 && !started; i++) {
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(started).toBe(true);
    const entry = startEntryWarmup();
    release({
      text: "Shared reading.",
      inferenceSource: "in_cloud",
      model: "m",
    });
    await flip;
    await entry;
    expect(cloudCalls).toHaveLength(1);
    const state = getTarotState(todayISO())!;
    expect(state.reading?.text).toBe("Shared reading.");
    // Entry still completes the reveal for the landing spread.
    expect(state.revealed).toEqual([0, 1, 2]);
  });

  it("a stored reading just warms its voice", async () => {
    saveTarotState(
      customSpread({
        revealed: [0, 1, 2],
        reading: { text: "Already here.", model: "cloud" },
      }),
    );
    const cards = cardsFromState(getTarotState(todayISO())!)!;
    await startTarotPregeneration(cards);
    expect(cloudCalls).toHaveLength(0);
    expect(vi.mocked(saveReading)).not.toHaveBeenCalled();
    expect(vi.mocked(prewarmTts).mock.calls[0][0]).toBe("Already here.");
  });

  it("skips cloud and voice when cloud mode is off", async () => {
    await savePrefs({ localOnly: true, roast: false, ttsMuted: false });
    const cards = dealtCards();
    await startTarotPregeneration(cards);
    expect(cloudCalls).toHaveLength(0);
    expect(getTarotState(todayISO())?.reading).toBeNull();
    expect(vi.mocked(prewarmTts)).not.toHaveBeenCalled();
  });

  it("drops the result when the deal changed mid-flight", async () => {
    const cards = dealtCards();
    let release!: (v: {
      text: string;
      inferenceSource: string;
      model: string;
    }) => void;
    let started = false;
    __setCloudFetchForTests(() => {
      started = true;
      return new Promise((res) => {
        release = res;
      });
    });
    const run = startTarotPregeneration(cards);
    for (let i = 0; i < 200 && !started; i++) {
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(started).toBe(true);
    const fresh = customSpread({
      cards: [
        { id: DECK[5].id, reversed: false },
        { id: DECK[6].id, reversed: false },
        { id: DECK[7].id, reversed: false },
      ],
      revealed: [],
    });
    saveTarotState(fresh);
    release({
      text: "Stale reading.",
      inferenceSource: "in_cloud",
      model: "m",
    });
    await run;
    expect(getTarotState(todayISO())?.cards).toEqual(fresh.cards);
    expect(getTarotState(todayISO())?.reading).toBeNull();
    expect(vi.mocked(saveReading)).not.toHaveBeenCalled();
    expect(vi.mocked(prewarmTts)).not.toHaveBeenCalled();
  });

  it("never rejects: failures just leave the tab to generate", async () => {
    const cards = dealtCards();
    __setCloudFetchForTests(async () => {
      throw new Error("cloud down");
    });
    await expect(startTarotPregeneration(cards)).resolves.toBeUndefined();
    expect(getTarotState(todayISO())?.reading).toBeNull();
  });
});

describe("tarot pickup gate", () => {
  it("awaitTarotWarmup resolves without waiting for the horoscope step", async () => {
    await saveSummary({
      text: "- Steady and kind.",
      status: "approved",
      diaryEntriesIncluded: 0,
      updatedAt: 1,
    });
    saveTarotState(customSpread({ revealed: [0, 1, 2] }));
    let releaseHoroscope!: (v: {
      text: string;
      inferenceSource: string;
      model: string;
    }) => void;
    __setCloudFetchForTests(async (modelId, input) => {
      cloudCalls.push({ modelId, input });
      if (input.includes("daily horoscope")) {
        return new Promise((res) => {
          releaseHoroscope = res;
        });
      }
      return {
        text: "Tarot first.",
        inferenceSource: "in_cloud",
        model: modelId,
      };
    });
    const run = startEntryWarmup();
    const pickup = awaitTarotWarmup();
    // The horoscope is still blocked: a pickup that waited for the
    // whole pipeline would hang here instead of resolving.
    const winner = await Promise.race([
      pickup.then(() => "pickup"),
      new Promise((r) => setTimeout(() => r("timeout"), 2000)),
    ]);
    expect(winner).toBe("pickup");
    await expect(pickup).resolves.toMatchObject({
      reading: { text: "Tarot first.", model: "cloud" },
    });
    releaseHoroscope({
      text: "Horoscope later.",
      inferenceSource: "in_cloud",
      model: "m",
    });
    await run;
  });
});
