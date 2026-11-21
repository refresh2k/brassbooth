/**
 * Pre-recorded interview prompt clips (Nov 20, 2026).
 *
 * The nine static interview prompts never change, so each is recorded
 * once with the Brassmaster voice (Fenrir, `gemini-3.8-flash-tts`) and
 * shipped as a static asset under `public/prompts/`. Playing a file
 * costs zero TTS quota; anything not in this map (quips, readings, a
 * question added later) keeps using live TTS.
 *
 * Pure: exact-text lookup only, no fetching here.
 */

import {
  BIRTH_MOMENT_PROMPT,
  BIRTH_PLACE_PROMPT,
  INTERVIEW_OPEN_QUESTIONS,
  TAROT_STEP_HEADING,
} from "./interview-steps";

/** Clip filenames, one obvious file per prompt. */
export const PROMPT_CLIP_FILES: Record<string, string> = {
  [BIRTH_MOMENT_PROMPT]: "birth-moment.mp3",
  [TAROT_STEP_HEADING]: "tarot.mp3",
  [BIRTH_PLACE_PROMPT]: "birth-place.mp3",
  [INTERVIEW_OPEN_QUESTIONS[0]]: "open-1.mp3",
  [INTERVIEW_OPEN_QUESTIONS[1]]: "open-2.mp3",
  [INTERVIEW_OPEN_QUESTIONS[2]]: "open-3.mp3",
  [INTERVIEW_OPEN_QUESTIONS[3]]: "open-4.mp3",
  [INTERVIEW_OPEN_QUESTIONS[4]]: "open-5.mp3",
  [INTERVIEW_OPEN_QUESTIONS[5]]: "open-6.mp3",
};

/** All nine static prompt texts, in interview ask order. */
export const STATIC_PROMPTS: string[] = [
  BIRTH_MOMENT_PROMPT,
  TAROT_STEP_HEADING,
  BIRTH_PLACE_PROMPT,
  ...INTERVIEW_OPEN_QUESTIONS,
];

/**
 * Playable URL for a prompt's clip, or null when the text has no
 * clip (dynamic content, or a question added later without one).
 */
export function clipUrlForPrompt(text: string): string | null {
  const file = PROMPT_CLIP_FILES[text];
  return file ? `/prompts/${file}` : null;
}
