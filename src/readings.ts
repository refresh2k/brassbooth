/**
 * Reading history, stored on this device only (localStorage),
 * scoped by a random device id (no accounts in scope). Only
 * generated reading text plus the already-approved summary inputs
 * are saved — never birth data, raw answers, or diary text.
 * History is append-only, newest first, capped so a long-lived
 * device can't outgrow the storage quota.
 */
import { cleanGeneratedText } from "./clean-text";
import type { Card } from "./deck";

export type ReadingType =
  | "horoscope"
  | "tarot"
  | "chart-planet"
  | "chart-house"
  | "chart-full"
  | "ouija";

export interface Reading {
  id: string;
  type: ReadingType;
  title: string;
  text: string;
  model: string;
  inferenceSource: string;
  meta: Record<string, string>;
  createdAtMillis: number;
}

const DEVICE_KEY = "local-sky-device";
const STORE_KEY = "local-sky-readings-v1";
/** Newest readings kept on the device; older ones roll off. */
const MAX_STORED = 200;

/**
 * Encode drawn cards for a saved reading's meta: reversed cards
 * carry the ":reversed" flag, upright cards carry nothing. Pure.
 */
export function tarotCardsMeta(cards: Card[]): string {
  return cards.map((c) => (c.reversed ? `${c.id}:reversed` : c.id)).join(",");
}

export function clearDeviceId(): void {
  try {
    localStorage.removeItem(DEVICE_KEY);
  } catch {
    // ignore
  }
}

export function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.floor(Math.random() * 1e12)}`;
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

function loadAll(): Reading[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (r): r is Reading =>
          typeof r === "object" && r !== null && "type" in r && "text" in r,
      )
      .sort((a, b) => b.createdAtMillis - a.createdAtMillis);
  } catch {
    return [];
  }
}

function persistAll(list: Reading[]): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, MAX_STORED)));
  } catch {
    // Quota pressure: keep the newest half and try once more.
    try {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify(list.slice(0, Math.floor(MAX_STORED / 2))),
      );
    } catch {
      // Storage is full or blocked — history is a convenience, the
      // reading itself has already been shown.
    }
  }
}

/** Clean on read so older stored text displays the same as new. */
function present(r: Reading): Reading {
  return { ...r, text: cleanGeneratedText(r.text) };
}

export async function saveReading(
  reading: Omit<Reading, "id" | "createdAtMillis">,
): Promise<string> {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.floor(Math.random() * 1e12)}`;
  const full: Reading = { ...reading, id, createdAtMillis: Date.now() };
  const list = loadAll();
  list.unshift(full);
  persistAll(list);
  return id;
}

export async function listReadings(
  type: ReadingType,
  max = 20,
): Promise<Reading[]> {
  const out: Reading[] = [];
  for (const r of loadAll()) {
    if (r.type !== type) continue;
    out.push(present(r));
    if (out.length >= max) break;
  }
  return out;
}

/** Recent readings of every type, newest first (for the calendar). */
export async function listRecentReadings(max = 200): Promise<Reading[]> {
  return loadAll().slice(0, max).map(present);
}
