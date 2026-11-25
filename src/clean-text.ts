/**
 * Shared cleaner for model-generated prose (Nov 22, 2026).
 *
 * The Brassmaster casting invites theatrical stage directions, which
 * render as literal junk — readings display as plain text
 * (`white-space: pre-wrap`), never markdown. One cleaner at the
 * generation boundary (`src/cloud.ts`) plus the same cleaner where
 * saved readings display keeps every surface clean, including text
 * saved before this fix. Idempotent: cleaning twice is a no-op.
 */

/**
 * Prompt-side instruction, shared by every Brassmaster-casting prompt
 * (via `src/voice.ts`) and the summary prompts (`src/summary.ts`):
 * the voice stays, the foley goes.
 */
export const NO_STAGE_DIRECTIONS =
  "Write only what the Brassmaster says aloud — no stage directions, " +
  "no sound effects, no asterisk or bracketed asides. ";

/**
 * Prompt-side instruction, shared the same way: readings open with the
 * reading itself. The persona stays; the midway patter goes. Mirrors
 * CHART_NO_BARKER (src/chart-view.ts), which fixed this for chart
 * readings only — this constant carries the rule to every reading.
 */
export const NO_BARKER =
  "Reading rule: open directly with the reading itself — no greeting, " +
  "no welcome, no carnival-barker framing anywhere: no midway patter, " +
  "no \"step right up\", no \"welcome, my friend\", no addressing " +
  "the seeker before the reading starts. ";

/**
 * Strip stage directions, sound effects, and asterisk narration from
 * model prose, then repair the seams. Removes every `*...*` span
 * wherever it appears, a leading aside in parentheses or brackets,
 * and any stray asterisks; collapses doubled spaces, drops a space
 * before punctuation, trims leading punctuation, and normalizes
 * blank lines. Legitimate mid-text parentheses and ordinary prose
 * are otherwise untouched. Pure.
 */
export function cleanGeneratedText(text: string): string {
  let out = text.replace(/\r\n/g, "\n");
  // Every asterisk-wrapped span, wherever it appears: stage
  // directions and sound effects, never formatting in plain text.
  out = out.replace(/\*[^*]*?\*/g, "");
  // A stage-direction aside in parentheses or brackets, but only
  // when it opens the text — mid-text parentheses are legitimate.
  let prev = "";
  while (prev !== out) {
    prev = out;
    out = out.replace(/^\s*[\(\[][^()\[\]\n]*[\)\]]\s?/, "");
  }
  // Stray asterisks left behind (unpaired, emphasis attempts).
  out = out.replace(/\*/g, "");
  // Seam repair: doubled spaces, space before punctuation, blank
  // lines a removal leaves behind, leading punctuation/whitespace.
  out = out.replace(/[ \t]+/g, " ");
  out = out.replace(/ +\n/g, "\n").replace(/\n +/g, "\n");
  out = out.replace(/ ([,.;:!?%…’'"”)\]])/g, "$1");
  out = out.replace(/ ([,.;:!?%…’'"”)\]])/g, "$1");
  out = out.replace(/\n{3,}/g, "\n\n");
  out = out.replace(/^[\s,.;:!?\-–—…'"“”‘’()\[\]]+/, "");
  return out.trim();
}
