/**
 * Reading history in Firestore, scoped by a random device id stored
 * locally (no accounts in scope). Only cloud-bound content is saved:
 * generated reading text plus the already-approved summary inputs —
 * never birth data, raw answers, or diary text. History is
 * append-only; rules enforce the shape (see firestore.rules).
 */
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  addDoc,
} from "firebase/firestore";
import { cleanGeneratedText } from "./clean-text";
import type { Card } from "./deck";
import { getFirebase } from "./firebase";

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

export async function saveReading(
  reading: Omit<Reading, "id" | "createdAtMillis">,
): Promise<string> {
  const { db } = getFirebase();
  const ref = await addDoc(
    collection(db, "devices", getDeviceId(), "readings"),
    {
      type: reading.type,
      title: reading.title,
      text: reading.text,
      model: reading.model,
      inferenceSource: reading.inferenceSource,
      meta: reading.meta,
      createdAt: serverTimestamp(),
    },
  );
  return ref.id;
}

function toReading(doc: { id: string; data: () => unknown }): Reading {
  const d = doc.data() as {
    type?: unknown;
    title?: unknown;
    text?: unknown;
    model?: unknown;
    inferenceSource?: unknown;
    meta?: unknown;
    createdAt?: { toMillis?: () => number };
  };
  return {
    id: doc.id,
    type: d.type as ReadingType,
    title: String(d.title ?? ""),
    // Readings saved before the stage-direction fix already contain
    // the junk — clean on read so every display shows clean text.
    text: cleanGeneratedText(String(d.text ?? "")),
    model: String(d.model ?? ""),
    inferenceSource: String(d.inferenceSource ?? ""),
    meta: (d.meta as Record<string, string>) ?? {},
    createdAtMillis:
      typeof d.createdAt?.toMillis === "function"
        ? d.createdAt.toMillis()
        : Date.now(),
  };
}

export async function listReadings(
  type: ReadingType,
  max = 20,
): Promise<Reading[]> {
  const { db } = getFirebase();
  const snap = await getDocs(
    query(
      collection(db, "devices", getDeviceId(), "readings"),
      orderBy("createdAt", "desc"),
      limit(100),
    ),
  );
  const out: Reading[] = [];
  for (const doc of snap.docs) {
    const r = toReading(doc);
    if (r.type !== type) continue;
    out.push(r);
    if (out.length >= max) break;
  }
  return out;
}

/** Recent readings of every type, newest first (for the calendar). */
export async function listRecentReadings(max = 200): Promise<Reading[]> {
  const { db } = getFirebase();
  const snap = await getDocs(
    query(
      collection(db, "devices", getDeviceId(), "readings"),
      orderBy("createdAt", "desc"),
      limit(max),
    ),
  );
  return snap.docs.map(toReading);
}
