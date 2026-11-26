/**
 * Karaoke highlight for the Brassmaster voice: while he talks, the
 * word he is saying glows on the plate, tracking playback as the
 * words go by.
 *
 * Gemini TTS returns plain audio with no word timestamps, so timing
 * is estimated: words share the audio duration weighted by length
 * (a long word holds the spotlight longer than "a"), and the
 * controller repaints the current word off the audio clock. The
 * estimate drifts on dramatic pauses, but it never misleads for
 * long — every repaint re-anchors to the true playback position.
 *
 * Wiring per reading view: render the spoken text with
 * `renderSpokenWords`, then `mountSpeechHighlight` with the live
 * `speechProgress` clock from `tts.ts`. The controller retires
 * itself when the view unmounts and clears the glow whenever speech
 * is idle (muted, blocked, stopped, finished), so stale highlights
 * never linger.
 */

export interface SpokenToken {
  text: string;
  isWord: boolean;
}

/**
 * Split text into word and whitespace runs, preserving every gap
 * and newline so the rendered plate reads exactly like the plain
 * text it replaces. Pure.
 */
export function tokenizeSpoken(text: string): SpokenToken[] {
  const parts = text.match(/\S+|\s+/g) ?? [];
  return parts.map((text) => ({ text, isWord: /\S/.test(text) }));
}

/**
 * Minimal span surface the painter needs; real elements satisfy
 * this (their wider `scrollIntoView` accepts our options).
 */
export interface WordSpan {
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
 * Plate HTML for spoken text: each word wrapped in a `.w` span,
 * whitespace runs passed through untouched (the plate's `pre-wrap`
 * keeps newlines). Escaped — generated prose can carry `&`, `<`,
 * `>` that must show literally. Pure.
 */
export function spokenWordsHtml(text: string): string {
  return tokenizeSpoken(text)
    .map((t) =>
      t.isWord ? `<span class="w">${escapeHtml(t.text)}</span>` : escapeHtml(t.text),
    )
    .join("");
}

/**
 * Render spoken text into a plate and return its words in order
 * (the timing weights). A plain `textContent`-style reset for
 * non-spoken states — callers set `textContent` directly there.
 */
export function renderSpokenWords(
  container: { innerHTML: string },
  text: string,
): string[] {
  container.innerHTML = spokenWordsHtml(text);
  return tokenizeSpoken(text)
    .filter((t) => t.isWord)
    .map((t) => t.text);
}

/**
 * Timing weight per word: its characters plus one for the gap after
 * it, so the spotlight lingers on long words and never sticks on
 * empty ones. Pure.
 */
export function wordWeights(words: string[]): number[] {
  return words.map((w) => Math.max(1, w.length) + 1);
}

/**
 * Index of the word under the audio clock: words share `duration`
 * in proportion to their weights, and the clock lands inside one
 * word's slice. Returns -1 when there is nothing to highlight —
 * no words, no (valid) duration, or a clock outside playback.
 * Clamped and total-order safe: never NaN, never out of range.
 * Pure.
 */
export function wordIndexAtTime(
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
 * Move the `.saying` glow to word `index` (-1 clears it). The lit
 * word is eased into view only when it sits outside the viewport
 * (`block: "nearest"` never yanks a reading the seeker is already
 * looking at). Idempotent — repeat calls just re-apply.
 */
export function paintSpokenWord(words: WordSpan[], index: number): void {
  for (let i = 0; i < words.length; i++) {
    if (i === index) words[i].classList.add("saying");
    else words[i].classList.remove("saying");
  }
  const lit = words[index];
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
 * audio clock and move the glow to the word under it; when the
 * clock reports idle (muted, blocked, stopped, finished), clear
 * the glow. The loop retires itself when the view unmounts, like
 * the TTS control tick — no cross-route leak.
 *
 * `wordsOf` is consulted fresh each frame so progressively
 * revealed text (the oracle's word-by-word arrival) highlights
 * correctly mid-reveal; the index clamps to the spans on the
 * plate. `weightsOf` must list one weight per eventual word.
 */
export function mountSpeechHighlight(
  container: { readonly isConnected: boolean },
  wordsOf: () => WordSpan[],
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
    const words = wordsOf();
    let index = -1;
    if (reading && words.length > 0) {
      // Timed against the FULL text, then clamped to the spans on
      // the plate: timing against the rendered prefix instead would
      // run the glow ahead while a reveal is still arriving.
      index = wordIndexAtTime(
        weightsOf(),
        reading.currentTime,
        reading.duration,
      );
      if (index >= words.length) index = words.length - 1;
    }
    if (index !== lastIndex) {
      lastIndex = index;
      paintSpokenWord(words, index);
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
