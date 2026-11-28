/**
 * Persistent TTS replay cache: every synthesized Brassmaster clip is
 * saved to IndexedDB after generation, and replays from there instead
 * of re-synthesizing — across tabs, views, and visits. All speech
 * funnels through `speakText`/`prewarmTts` in `tts.ts`, so every play
 * site (Today, Oracle, interview prompts and quips) replays without
 * touching quota again for the same text.
 *
 * Records carry the full text plus a voice tag (model, voice,
 * language). A hit replays only when both match exactly, so a voice
 * change or a hash collision can never voice the wrong audio — the
 * key is just a lookup shortcut. Oldest-saved clips evict past the
 * caps below.
 *
 * The cache NEVER breaks speech: every function resolves gracefully
 * (miss / no-op) when IndexedDB is missing, blocked, or failing.
 */

const DB_NAME = "local-sky-tts";
const VERSION = 1;
const CLIPS = "clips";

/** Evict oldest-saved past 40 clips — every plate stays replayable. */
export const TTS_CACHE_MAX_CLIPS = 40;
/** ... or past ~48 MB of WAV (a minute is ~2.8 MB at 24 kHz mono). */
export const TTS_CACHE_MAX_BYTES = 48 * 1024 * 1024;

export interface TtsClip {
  key: string;
  tag: string;
  text: string;
  wav: Uint8Array;
  bytes: number;
  savedAt: number;
}

/**
 * FNV-1a 32-bit hash as 8 hex chars. Sync and dependency-free —
 * `crypto.subtle` is async and missing on some booth browsers. The
 * full text is stored and verified on read, so a collision degrades
 * to one extra synthesis, never wrong audio. Pure.
 */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * Stable lookup key for `text`. The length suffix keeps prefixes
 * distinct; generation safety comes from the stored tag + text, not
 * the key. Pure.
 */
export function ttsCacheKey(text: string): string {
  return `v1:${hashText(text)}:${text.length}`;
}

function dbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = (): void => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CLIPS)) {
          db.createObjectStore(CLIPS, { keyPath: "key" });
        }
      };
      req.onsuccess = (): void => resolve(req.result);
      req.onerror = (): void => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDB();
  try {
    return await new Promise<T>((resolve, reject) => {
      try {
        const tx = db.transaction(CLIPS, mode);
        const req = run(tx.objectStore(CLIPS));
        req.onsuccess = (): void => resolve(req.result);
        req.onerror = (): void => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  } finally {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
}

async function listClips(): Promise<TtsClip[]> {
  const db = await openDB();
  try {
    return await new Promise<TtsClip[]>((resolve, reject) => {
      try {
        const out: TtsClip[] = [];
        const tx = db.transaction(CLIPS, "readonly");
        const req = tx.objectStore(CLIPS).openCursor();
        req.onsuccess = (): void => {
          const cursor = req.result;
          if (!cursor) {
            resolve(out);
            return;
          }
          out.push(cursor.value as TtsClip);
          cursor.continue();
        };
        req.onerror = (): void => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  } finally {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
}

/**
 * Oldest-saved keys to drop so `clips` fits both caps. The survivors
 * are the newest clips by save time; ties break by key so eviction is
 * deterministic. Pure.
 */
export function evictKeys(clips: TtsClip[]): string[] {
  const sorted = [...clips].sort(
    (a, b) => a.savedAt - b.savedAt || (a.key < b.key ? -1 : 1),
  );
  let bytes = sorted.reduce((n, c) => n + c.bytes, 0);
  const drop: string[] = [];
  while (
    (sorted.length - drop.length > TTS_CACHE_MAX_CLIPS ||
      bytes > TTS_CACHE_MAX_BYTES) &&
    drop.length < sorted.length
  ) {
    const victim = sorted[drop.length];
    drop.push(victim.key);
    bytes -= victim.bytes;
  }
  return drop;
}

/**
 * Saved WAV for `text` when the voice tag matches exactly, else null.
 * Returns a copy — the caller may play it without aliasing the store.
 * Never throws: every failure is a cache miss.
 */
export async function ttsCacheGet(
  text: string,
  tag: string,
): Promise<Uint8Array | null> {
  try {
    if (!dbAvailable()) return null;
    const rec = await withStore<TtsClip | undefined>("readonly", (s) =>
      s.get(ttsCacheKey(text)),
    );
    if (!rec || rec.tag !== tag || rec.text !== text) return null;
    if (!(rec.wav instanceof Uint8Array) || rec.wav.byteLength === 0) {
      return null;
    }
    const out = new Uint8Array(rec.wav.byteLength);
    out.set(rec.wav);
    return out;
  } catch {
    return null;
  }
}

/**
 * Save freshly synthesized `wav` for `text` under `tag`, evicting
 * oldest-saved past the caps. Fire-and-forget safe: never throws,
 * never rejects — an unwritable cache just means the next play
 * synthesizes again.
 */
export async function ttsCachePut(
  text: string,
  tag: string,
  wav: Uint8Array,
): Promise<void> {
  try {
    if (!dbAvailable()) return;
    if (wav.byteLength === 0) return;
    const bytes = new Uint8Array(wav.byteLength);
    bytes.set(wav);
    const rec: TtsClip = {
      key: ttsCacheKey(text),
      tag,
      text,
      wav: bytes,
      bytes: bytes.byteLength,
      savedAt: Date.now(),
    };
    await withStore("readwrite", (s) => s.put(rec));
    // Best-effort eviction: the clip above is safe even when this fails.
    try {
      const keys = evictKeys(await listClips());
      for (const key of keys) {
        await withStore("readwrite", (s) => s.delete(key));
      }
    } catch {
      // ignore
    }
  } catch {
    // ignore
  }
}

/** Wipe every saved clip (full booth reset). Never throws. */
export async function clearTtsCache(): Promise<void> {
  try {
    if (!dbAvailable()) return;
    await withStore("readwrite", (s) => s.clear());
  } catch {
    // ignore
  }
}
