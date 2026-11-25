/**
 * Profile summary: fixed Nano prompt, input assembly, and leak scanner.
 * The summary is the ONLY thing that ever leaves the device — the scanner
 * guards it against identifying fragments before approval.
 */
import { NO_BARKER, NO_STAGE_DIRECTIONS } from "./clean-text";
import type { BirthData, DiaryEntry } from "./store";

/**
 * Brief section 3.2, hardened: the "astrological profiler" framing made
 * the model demand placements instead of profiling the interview words,
 * and thin answers made it refuse outright. It now always answers from
 * the answers given and never solicits birth data (which never leaves
 * the device).
 */
export const SUMMARY_PROMPT =
  "You are profiling the user's own words from a fortune-booth intake " +
  "interview. Summarize their emotional state, current life themes, and " +
  "primary concerns into exactly 3-4 bullet points (under 120 words). " +
  "Do NOT include dates, names, or locations. " +
  "Always produce the bullets from the answers given, even if they are " +
  "short, vague, or playful — never refuse, never say you cannot " +
  "summarize, and never ask for more data. Never ask for birth dates, " +
  "birth times, birthplaces, or astrological placements; you will not " +
  "receive them. If the answers are too brief to profile deeply, write " +
  "gentle general bullets (e.g. a guarded mood, keeping things light) " +
  "rather than inventing specifics. Use plain English with no " +
  "mechanical sound effects. Write only the summary bullets — no " +
  "stage directions, no sound effects, no asterisk or bracketed asides.";

const MAX_INPUT_CHARS = 2000;

export function buildSummaryInput(
  answers: string[],
  diary: DiaryEntry[],
): string {
  const lines: string[] = ["Interview answers:"];
  for (const a of answers) lines.push(`- ${a}`);
  if (diary.length > 0) {
    lines.push("Recent diary entries (mood + themes only):");
    for (const d of diary) lines.push(`- [${d.mood}] ${d.text}`);
  }
  let input = lines.join("\n");
  if (input.length > MAX_INPUT_CHARS) {
    input = `${input.slice(0, MAX_INPUT_CHARS)}…`;
  }
  return `${input}\n\n${SUMMARY_PROMPT}`;
}

export function reflectionPrompt(summary: string): string {
  return (
    "You are the Brassmaster. Based on this approved profile summary, " +
    "write an encouraging 2-sentence reflection for today with a wink of " +
    "booth-showman charm. Use plain English with no mechanical sound " +
    "effects. " +
    NO_STAGE_DIRECTIONS +
    NO_BARKER +
    "No questions, no advice list.\n" +
    `Summary:\n${summary}`
  );
}

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/**
 * Scan summary text for identifying fragments: years, clock times,
 * month names, and birthplace tokens. Returns unique matches.
 * Conservative by design — may flag innocent words; the UI warns
 * rather than blocks so the user stays in control.
 */
export function findLeaks(text: string, birth: BirthData | null): string[] {
  const leaks = new Set<string>();
  for (const m of text.match(/\b(19|20)\d{2}\b/g) ?? []) leaks.add(m);
  for (const m of text.match(/\b\d{1,2}:\d{2}\b/g) ?? []) leaks.add(m);
  const words = new Set(
    text
      .toLowerCase()
      .split(/[^a-zà-ÿ']+/)
      .filter((w) => w.length > 2),
  );
  for (const month of MONTHS) {
    if (words.has(month)) leaks.add(month);
  }
  if (birth) {
    const tokens = birth.placeLabel
      .toLowerCase()
      .split(/[^a-zà-ÿ']+/)
      .filter((w) => w.length > 2);
    for (const token of tokens) {
      if (words.has(token)) leaks.add(token);
    }
    if (birth.dateISO && text.includes(birth.dateISO)) {
      leaks.add(birth.dateISO);
    }
  }
  return [...leaks].sort();
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
