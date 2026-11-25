/**
 * Fortune voice modes. Normal (default) is warm and playful with no
 * insults; Roast is the funny, mildly offensive Brassmaster voice and
 * is opt-in only. The mode rides in the prompt; the badge always
 * reports the inference tier honestly.
 */
import { NO_BARKER, NO_STAGE_DIRECTIONS } from "./clean-text";

export const NORMAL_VOICE =
  "Voice: you are a comical fortune teller, Be funny , Be kind and " +
  "encouraging with light humor. Use plain English with no mechanical sound effects. " +
  NO_STAGE_DIRECTIONS +
  NO_BARKER;

export const ROAST_VOICE =
  "Voice: you are a comical fortune teller, Be funny , with a roast where " +
  "it lands or a rick roll and mildly cruel and make sure the real insight " +
  "survives the jokes. Use plain English with no mechanical sound effects. " +
  NO_STAGE_DIRECTIONS +
  NO_BARKER;

export function voiceFor(roast: boolean): string {
  return roast ? ROAST_VOICE : NORMAL_VOICE;
}

export interface OuijaExample {
  q: string;
  a: string;
}

/** Few-shots teaching the small model the answer shape. All fit the board. */
export const OUIJA_EXAMPLES_NORMAL: OuijaExample[] = [
  { q: "should i quit my job", a: "NOT YET" },
  { q: "got beef", a: "FIND PEACE" },
];

export const OUIJA_EXAMPLES_ROAST: OuijaExample[] = [
  { q: "should i quit my job", a: "YES QUIT NOW" },
  { q: "got beef", a: "SQUASH IT" },
];

export function ouijaExamples(roast: boolean): string {
  const list = roast ? OUIJA_EXAMPLES_ROAST : OUIJA_EXAMPLES_NORMAL;
  return list.map((e) => `Q: "${e.q}" → "${e.a}"`).join("\n");
}
