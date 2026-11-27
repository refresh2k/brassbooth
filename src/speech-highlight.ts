/**
 * Sentence highlight for the Brassmaster voice: while he talks, the
 * sentence he is saying glows on the plate, tracking playback as the
 * sentences go by.
 *
 * Gemini TTS returns plain audio with no word timestamps, so timing
 * is estimated: sentences share the audio duration weighted by length
 * (a long sentence holds the spotlight longer than "Encore!"), and the
 * controller repaints the current sentence off the audio clock. Word
 * timing drifted visibly on dramatic pauses; sentence granularity
 * absorbs that drift so the glow never feels out of step. Every
 * repaint still re-anchors to the true playback position.
 *
 * Wiring per reading view: render the spoken text with
 * `renderSpokenSentences`, then `mountSpeechHighlight` with the live
 * `speechProgress` clock from `tts.ts`. The controller retires
 * itself when the view unmounts and clears the glow whenever speech
 * is idle (muted, blocked, stopped, finished), so stale highlights
 * never linger.
 */

export interface SpokenSentence {
  text: string;
  isSentence: boolean;
}

/** Short forms whose trailing period never ends a sentence. */
const ABBREVIATIONS = new Set([
  "mr",
  "mrs",
  "ms",
  "dr",
  "sr",
  "jr",
  "st",
  "vs",
  "etc",
  "approx",
  "no",
  "fig",
]);

/**
 * True when a period at `termStart` is an abbreviation or initial
 * rather than a sentence end: "Mr.", "Dr.", "J.", "e.g.", "i.e.".
 * Only periods abbreviate — `!` and `?` always end a sentence. Pure.
 */
function isAbbreviationBoundary(
  text: string,
  termStart: number,
  termText: string,
): boolean {
  if (!termText.includes(".")) return false;
  const before = text.slice(0, termStart);
  if (/\b(e\.g|i\.e)$/i.test(before)) return true;
  const m = before.match(/([A-Za-z]{1,4})$/);
  if (!m) return false;
  const word = m[1];
  if (ABBREVIATIONS.has(word.toLowerCase())) return true;
  // A lone capital initial: "J. Smith" stays one sentence.
  return word.length === 1 && /[A-Z]/.test(word);
}

/**
 * Split text into sentence and whitespace runs, preserving every gap
 * and newline so the rendered plate reads exactly like the plain
 * text it replaces. A sentence ends at `.`, `!`, `?` (runs and
 * ellipsis included, closing quotes/parens kept) followed by
 * whitespace or the end of text; periods inside abbreviations,
 * initials, and decimals ("3.14") never split. A terminator-less
 * tail is one sentence. Pure.
 */
export function tokenizeSpokenSentences(text: string): SpokenSentence[] {
  if (text === "") return [];
  const tokens: SpokenSentence[] = [];
  let pos = 0;
  const lead = text.match(/^\s+/);
  if (lead) {
    tokens.push({ text: lead[0], isSentence: false });
    pos = lead[0].length;
  }
  if (pos >= text.length) return tokens;
  const ender = /([.!?…]+)(["'”’)\]}]*)(\s+|$)/g;
  ender.lastIndex = pos;
  let m: RegExpExecArray | null;
  while ((m = ender.exec(text)) !== null) {
    if (isAbbreviationBoundary(text, m.index, m[1])) continue;
    const sentenceEnd = m.index + m[1].length + m[2].length;
    const sentence = text.slice(pos, sentenceEnd);
    if (sentence.length > 0) {
      tokens.push({ text: sentence, isSentence: true });
    }
    const gap = m[3];
    if (gap.length > 0) {
      tokens.push({ text: gap, isSentence: false });
    }
    pos = sentenceEnd + gap.length;
    ender.lastIndex = pos;
    if (gap === "") break;
  }
  if (pos < text.length) {
    const tail = text.slice(pos);
    if (/^\s+$/.test(tail)) tokens.push({ text: tail, isSentence: false });
    else if (tail.length > 0) tokens.push({ text: tail, isSentence: true });
  }
  return tokens;
}

/**
 * Minimal span surface the painter needs; real elements satisfy
 * this (their wider `scrollIntoView` accepts our options).
 */
export interface SentenceSpan {
  readonly classList: {
    add(cls: string): void;
    remove(cls: string): void;
  };
  scrollIntoView?(options?: ScrollIntoViewOptions): void;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Plate HTML for spoken text: each sentence wrapped in an `.s` span,
 * whitespace runs passed through untouched (the plate's `pre-wrap`
 * keeps newlines). Escaped — generated prose can carry `&`, `<`,
 * `>` that must show literally. Pure.
 */
export function spokenSentencesHtml(text: string): string {
  return tokenizeSpokenSentences(text)
    .map((t) =>
      t.isSentence ? `<span class="s">${escapeHtml(t.text)}</span>` : escapeHtml(t.text),
    )
    .join("");
}

/**
 * Render spoken text into a plate and return its sentences in order
 * (the timing weights). A plain `textContent`-style reset for
 * non-spoken states — callers set `textContent` directly there.
 */
export function renderSpokenSentences(
  container: { innerHTML: string },
  text: string,
): string[] {
  container.innerHTML = spokenSentencesHtml(text);
  return tokenizeSpokenSentences(text)
    .filter((t) => t.isSentence)
    .map((t) => t.text);
}

/**
 * Timing weight per sentence: its characters plus one for the gap
 * after it, so the spotlight lingers on long sentences and the
 * between-sentence beat. Pure.
 */
export function sentenceWeights(sentences: string[]): number[] {
  return sentences.map((s) => Math.max(1, s.length) + 1);
}

/**
 * Index of the sentence under the audio clock: sentences share
 * `duration` in proportion to their weights, and the clock lands
 * inside one sentence's slice. Returns -1 when there is nothing to
 * highlight — no sentences, no (valid) duration, or a clock outside
 * playback. Clamped and total-order safe: never NaN, never out of
 * range. Pure.
 */
export function sentenceIndexAtTime(
  weights: number[],
  currentTime: number,
  duration: number,
): number {
  if (weights.length === 0) return -1;
  if (!Number.isFinite(currentTime) || !Number.isFinite(duration)) return -1;
  if (duration <= 0 || currentTime < 0) return -1;
  const total = weights.reduce((a, b) => a + (b > 0 ? b : 0), 0);
  if (total <= 0) return -1;
  if (currentTime >= duration) return weights.length - 1;
  let elapsed = (currentTime / duration) * total;
  for (let i = 0; i < weights.length; i++) {
    elapsed -= weights[i] > 0 ? weights[i] : 0;
    if (elapsed < 0) return i;
  }
  return weights.length - 1;
}

/**
 * Move the `.saying` glow to sentence `index` (-1 clears it). The
 * lit sentence is eased into view only when it sits outside the
 * viewport (`block: "nearest"` never yanks a reading the seeker is
 * already looking at). Idempotent — repeat calls just re-apply.
 */
export function paintSpokenSentence(sentences: SentenceSpan[], index: number): void {
  for (let i = 0; i < sentences.length; i++) {
    if (i === index) sentences[i].classList.add("saying");
    else sentences[i].classList.remove("saying");
  }
  const lit = sentences[index];
  if (lit && typeof lit.scrollIntoView === "function") {
    try {
      lit.scrollIntoView({ block: "nearest" });
    } catch {
      // Headless or detached: the glow still stands.
    }
  }
}

export interface SpeechClockReading {
  currentTime: number;
  duration: number;
}

/**
 * Follow live speech on a plate: every animation frame, read the
 * audio clock and move the glow to the sentence under it; when the
 * clock reports idle (muted, blocked, stopped, finished), clear
 * the glow. The loop retires itself when the view unmounts, like
 * the TTS control tick — no cross-route leak.
 *
 * `sentencesOf` is consulted fresh each frame so progressively
 * revealed text (the oracle's arrival) highlights correctly
 * mid-reveal; the index clamps to the spans on the plate.
 * `weightsOf` must list one weight per eventual sentence.
 */
export function mountSpeechHighlight(
  container: { readonly isConnected: boolean },
  sentencesOf: () => SentenceSpan[],
  weightsOf: () => number[],
  clock: () => SpeechClockReading | null,
): { destroy: () => void } {
  let dead = false;
  let lastIndex = -2;
  const frame =
    typeof requestAnimationFrame === "function"
      ? requestAnimationFrame
      : (fn: FrameRequestCallback): number => window.setTimeout(fn, 100);

  function tick(): void {
    if (dead || !container.isConnected) {
      dead = true;
      return;
    }
    const reading = clock();
    const sentences = sentencesOf();
    let index = -1;
    if (reading && sentences.length > 0) {
      // Timed against the FULL text, then clamped to the spans on
      // the plate: timing against the rendered prefix instead would
      // run the glow ahead while a reveal is still arriving.
      index = sentenceIndexAtTime(
        weightsOf(),
        reading.currentTime,
        reading.duration,
      );
      if (index >= sentences.length) index = sentences.length - 1;
    }
    if (index !== lastIndex) {
      lastIndex = index;
      paintSpokenSentence(sentences, index);
    }
    frame(tick);
  }
  frame(tick);
  return {
    destroy: () => {
      dead = true;
    },
  };
}
