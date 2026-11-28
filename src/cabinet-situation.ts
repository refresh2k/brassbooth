/**
 * Cabinet situation from previous logged data.
 *
 * The Cabinet's situation box opens on a guess drawn from what the
 * Booth already knows — recent reading text, diary moods, and the
 * approved summary — instead of a fixed default. The on-device model
 * (strict Nano, see nano-chat.ts) names the situation; when it is
 * missing, the shared keyword helper reads the same history locally.
 * Either way nothing typed or logged here leaves the device for this.
 */
import { recommendRemedy } from "./data/crystals-herbs";

export interface CabinetHistory {
  readings: Array<{ title: string; text: string }>;
  diary: Array<{ mood: string; text: string }>;
  summaryText: string | null;
}

/** True when there is anything to read a situation from. Pure. */
export function hasCabinetHistory(h: CabinetHistory): boolean {
  return (
    h.readings.length > 0 ||
    h.diary.length > 0 ||
    (h.summaryText ?? "").trim() !== ""
  );
}

export const CABINET_SITUATION_PROMPT =
  "You are the Brass Booth's cabinet keeper. Read the seeker's recent " +
  "readings and diary themes below and name what they are going through " +
  "right now as ONE short situation phrase of 2-5 words, lowercase, like " +
  "'restless sleep' or 'sensitive phone call'. Reply with ONLY the phrase " +
  "— no quotes, no punctuation, no explanation.";

const MAX_EXCERPT_CHARS = 300;
const MAX_INPUT_CHARS = 2000;

function excerpt(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  return t.length > MAX_EXCERPT_CHARS
    ? `${t.slice(0, MAX_EXCERPT_CHARS)}…`
    : t;
}

/** Assemble the history + prompt for the on-device call. Pure. */
export function buildCabinetSituationInput(h: CabinetHistory): string {
  const lines: string[] = [];
  if (h.readings.length > 0) {
    lines.push("Recent readings:");
    for (const r of h.readings.slice(0, 5)) {
      lines.push(`- [${r.title}] ${excerpt(r.text)}`);
    }
  }
  const diary = h.diary.filter((d) => d.text.trim() !== "").slice(0, 5);
  if (diary.length > 0) {
    lines.push("Recent diary entries (mood + themes):");
    for (const d of diary) {
      lines.push(`- [${d.mood.trim() === "" ? "no mood" : d.mood}] ${excerpt(d.text)}`);
    }
  }
  if ((h.summaryText ?? "").trim() !== "") {
    lines.push("Approved profile summary:");
    lines.push(excerpt(h.summaryText!));
  }
  let input = lines.join("\n");
  if (input.length > MAX_INPUT_CHARS) {
    input = `${input.slice(0, MAX_INPUT_CHARS)}…`;
  }
  return `${input}\n\n${CABINET_SITUATION_PROMPT}`;
}

const MAX_SITUATION_WORDS = 6;
const MAX_SITUATION_CHARS = 60;

/**
 * Clean a model reply down to a bare situation phrase: first line,
 * no quotes or markdown, lowercase, capped in words and length.
 * Empty when nothing usable remains. Pure.
 */
export function sanitizeCabinetSituation(raw: string): string {
  const first = raw.split("\n")[0] ?? "";
  const cleaned = first
    .replace(/[*_#"“”'‘’`]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[.?!:;,]+$/g, "")
    .trim()
    .toLowerCase();
  if (cleaned === "") return "";
  return cleaned
    .split(" ")
    .slice(0, MAX_SITUATION_WORDS)
    .join(" ")
    .slice(0, MAX_SITUATION_CHARS)
    .trim();
}

/**
 * No-model fallback: run the same history through the shared keyword
 * helper and take its headline situation — a reading about racing
 * thoughts yields "restless sleep". Empty with no logged data, so the
 * caller keeps the default. Pure.
 */
export function fallbackCabinetSituation(h: CabinetHistory): string {
  if (!hasCabinetHistory(h)) return "";
  const query = [
    ...h.readings.map((r) => `${r.title} ${r.text}`),
    ...h.diary.map((d) => `${d.mood} ${d.text}`),
    h.summaryText ?? "",
  ].join(" ");
  if (query.trim() === "") return "";
  return recommendRemedy(query).situations[0] ?? "";
}
