/**
 * Local-only stores (brief section 5).
 *
 * Birth data, interview turns, summaries, diary entries, and prefs live
 * in IndexedDB on this device and are never transmitted by this module.
 * Cloud payloads are built explicitly by the summary screen from the
 * user-approved text only.
 */

export interface BirthData {
  dateISO: string;
  timeHHMM: string;
  /** Resolved at save time so later reads need no timezone work. */
  utcISO: string;
  offsetHours: number;
  latitude: number;
  longitude: number;
  placeLabel: string;
  /**
   * Chart-reading generation, minted fresh on every save. Chart
   * readings are keyed to it, so each onboarding — including a
   * reset plus re-onboarding with identical birth data —
   * invalidates earlier chart readings. Records saved before this
   * field existed key off utcISO/latitude/longitude instead (see
   * chartKeyFor in chart-view.ts).
   */
  chartEpoch?: string;
}

/**
 * Confirmed birth moment from the onboarding wheel: date + time only
 * (no place yet — the interview adds that). Its presence means the
 * user passed the 18+ check and skips onboarding next visit.
 */
export interface ConfirmedMoment {
  dateISO: string;
  timeHHMM: string;
  confirmedAt: number;
}

export type TurnRole = "question" | "answer" | "reply";

export interface Turn {
  id: string;
  role: TurnRole;
  text: string;
  /** Where the reply was inferred, when known. */
  inferenceSource?: string;
  /** Interview step kind that produced this turn, when applicable. */
  step?: string;
  ts: number;
}

export type SummaryStatus = "draft" | "approved";

export interface Summary {
  text: string;
  status: SummaryStatus;
  diaryEntriesIncluded: number;
  updatedAt: number;
}

export interface DiaryEntry {
  dateISO: string;
  text: string;
  mood: string;
  updatedAt: number;
}

export interface Prefs {
  /** "Keep everything on this device": ONLY_ON_DEVICE, never cloud. */
  localOnly: boolean;
  /** Roast voice for fortunes (opt-in; default Normal). */
  roast: boolean;
  /** Brassmaster TTS muted (default false: readings speak aloud). */
  ttsMuted: boolean;
}

const DB_NAME = "local-sky";
const VERSION = 2;

const KV = "kv";
const TURNS = "turns";
const DIARY = "diary";
const BIRTH_KEY = "birth-data";
const SUMMARY_KEY = "summary";
const PREFS_KEY = "prefs";
const MOMENT_KEY = "birth-moment";

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = (): void => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
      if (!db.objectStoreNames.contains(TURNS)) {
        db.createObjectStore(TURNS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(DIARY)) {
        db.createObjectStore(DIARY, { keyPath: "dateISO" });
      }
    };
    req.onsuccess = (): void => resolve(req.result);
    req.onerror = (): void => reject(req.error);
  });
}

async function withStore<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDB();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = run(tx.objectStore(store));
      req.onsuccess = (): void => resolve(req.result);
      req.onerror = (): void => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function withCursor<T>(
  store: string,
  collect: (out: T[], cursor: IDBCursorWithValue) => void,
): Promise<T[]> {
  const db = await openDB();
  try {
    return await new Promise<T[]>((resolve, reject) => {
      const out: T[] = [];
      const tx = db.transaction(store, "readonly");
      const req = tx.objectStore(store).openCursor();
      req.onsuccess = (): void => {
        const cursor = req.result;
        if (!cursor) {
          resolve(out);
          return;
        }
        collect(out, cursor);
        cursor.continue();
      };
      req.onerror = (): void => reject(req.error);
    });
  } finally {
    db.close();
  }
}

function kvGet<T>(key: string): Promise<T | null> {
  return withStore(KV, "readonly", (s) => s.get(key)).then((v: unknown) =>
    v == null ? null : (v as T),
  );
}

function kvPut(key: string, value: unknown): Promise<void> {
  return withStore(KV, "readwrite", (s) => s.put(value, key)).then(
    () => undefined,
  );
}

function kvDelete(key: string): Promise<void> {
  return withStore(KV, "readwrite", (s) => s.delete(key)).then(
    () => undefined,
  );
}

export function saveBirthData(data: BirthData): Promise<void> {
  // Every save is a fresh onboarding: mint a new chart epoch so
  // chart readings saved under any earlier epoch never resurface.
  // (A reset clears this record; the next onboarding saves anew.)
  return kvPut(BIRTH_KEY, { ...data, chartEpoch: newTurnId() });
}

export function getBirthData(): Promise<BirthData | null> {
  return kvGet<BirthData>(BIRTH_KEY);
}

export function clearBirthData(): Promise<void> {
  return kvDelete(BIRTH_KEY);
}

export function saveBirthMoment(moment: ConfirmedMoment): Promise<void> {
  return kvPut(MOMENT_KEY, moment);
}

export function getBirthMoment(): Promise<ConfirmedMoment | null> {
  return kvGet<ConfirmedMoment>(MOMENT_KEY);
}

export function clearBirthMoment(): Promise<void> {
  return kvDelete(MOMENT_KEY);
}

export function addTurn(turn: Turn): Promise<void> {
  return withStore(TURNS, "readwrite", (s) => s.put(turn)).then(
    () => undefined,
  );
}

export function getTurns(): Promise<Turn[]> {
  return withCursor<Turn>(TURNS, (out, c) =>
    out.push(c.value as Turn),
  ).then((turns) => turns.sort((a, b) => a.ts - b.ts));
}

export function clearTurns(): Promise<void> {
  return withStore(TURNS, "readwrite", (s) => s.clear()).then(
    () => undefined,
  );
}

export function saveSummary(summary: Summary): Promise<void> {
  return kvPut(SUMMARY_KEY, summary);
}

export function clearSummary(): Promise<void> {
  return kvDelete(SUMMARY_KEY);
}

/**
 * Wipe every local store (birth moment & data, interview turns,
 * summary, diary entries, preferences, and custom card back).
 */
export async function clearAllLocalData(): Promise<void> {
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([KV, TURNS, DIARY], "readwrite");
      tx.objectStore(KV).clear();
      tx.objectStore(TURNS).clear();
      tx.objectStore(DIARY).clear();
      tx.oncomplete = (): void => resolve();
      tx.onerror = (): void => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function getSummary(): Promise<Summary | null> {
  return kvGet<Summary>(SUMMARY_KEY);
}

export function saveDiaryEntry(entry: DiaryEntry): Promise<void> {
  return withStore(DIARY, "readwrite", (s) => s.put(entry)).then(
    () => undefined,
  );
}

export function getDiaryEntry(dateISO: string): Promise<DiaryEntry | null> {
  return withStore(DIARY, "readonly", (s) => s.get(dateISO)).then(
    (v: unknown) => (v == null ? null : (v as DiaryEntry)),
  );
}

export function getDiaryEntries(limit = 30): Promise<DiaryEntry[]> {
  return withCursor<DiaryEntry>(DIARY, (out, c) =>
    out.push(c.value as DiaryEntry),
  ).then((entries) =>
    entries.sort((a, b) => (a.dateISO < b.dateISO ? 1 : -1)).slice(0, limit),
  );
}

const DEFAULT_PREFS: Prefs = { localOnly: false, roast: false, ttsMuted: false };

export function getPrefs(): Promise<Prefs> {
  return kvGet<Partial<Prefs>>(PREFS_KEY).then((p) => ({ ...DEFAULT_PREFS, ...p }));
}

export function savePrefs(prefs: Prefs): Promise<void> {
  return kvPut(PREFS_KEY, prefs);
}

/** Which card back renders everywhere a back appears. */
export type ActiveBack = "custom" | "deck";

const CUSTOM_BACK_KEY = "custom-card-back";
const ACTIVE_BACK_KEY = "active-back";

/**
 * The saved custom back as a data URL, or null when the user never
 * saved one (or deleted it). IndexedDB holds the bytes — far too big
 * for localStorage — so a saved back survives reloads and renders
 * with no network at all.
 */
export function getCustomBackImage(): Promise<string | null> {
  return kvGet<string>(CUSTOM_BACK_KEY);
}

/** Persist a generated back. Does not change which back is active. */
export function saveCustomBackImage(dataUrl: string): Promise<void> {
  return kvPut(CUSTOM_BACK_KEY, dataUrl);
}

/**
 * Delete the saved custom back and fall back to deck backs, so the
 * store can never strand `active` on an image that is gone.
 */
export function deleteCustomBackImage(): Promise<void> {
  return kvDelete(CUSTOM_BACK_KEY)
    .then(() => kvPut(ACTIVE_BACK_KEY, "deck"))
    .then(() => undefined);
}

/** Which back is active. Defaults to the deck back. */
export function getActiveBack(): Promise<ActiveBack> {
  return kvGet<ActiveBack>(ACTIVE_BACK_KEY).then((v) =>
    v === "custom" ? "custom" : "deck",
  );
}

export function setActiveBack(which: ActiveBack): Promise<void> {
  return kvPut(ACTIVE_BACK_KEY, which);
}

export function newTurnId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
}
