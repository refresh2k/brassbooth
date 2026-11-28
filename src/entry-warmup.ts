/**
 * Entry warm-up: background pre-generation kicked off by Enter Booth.
 *
 * While the seeker lands on the Tarot page, three things generate
 * without a tap and without a loading screen on their tabs:
 *
 * 1. The summary draft — so the Today page's review shows already
 *    written (never clobbered, never regenerated behind the user).
 * 2. The picked cards' tarot reading plus its voice — so the Tarot
 *    page opens with its reading already on it, speaking instantly.
 *    The interview's daily spread is reused; when none was dealt yet,
 *    the same seeded daily draw the DRAW button deals is dealt here.
 *    The interview's first card flip starts this same generation
 *    early (shared, never doubled) so it is usually done by entry.
 * 3. Today's horoscope plus its TTS audio — but ONLY once its
 *    privacy dependency is met: an approved summary. A draft still
 *    awaiting review is never sent anywhere, so on a first entry
 *    this step waits and the normal post-approval Today flow runs
 *    unchanged.
 *
 * Every step mirrors its view's generation path (same prompts, same
 * saves, same gates) and degrades to it: anything the warm-up skips
 * or fails still generates on its tab exactly as before. The
 * pipeline never throws — background work must never break entry —
 * and concurrent Enter Booth presses share one run.
 */
import { cloudGenerate } from "./cloud";
import { cleanGeneratedText } from "./clean-text";
import {
  buildTarotInput,
  cardDisplayName,
  drawCards,
  type Card,
} from "./deck";
import { getDeck } from "./decks";
import { drawNote, getDayDraw } from "./data/runes";
import { isFirebaseConfigured } from "./firebase";
import { askNano, askNanoStrict } from "./nano-chat";
import {
  getDeviceId,
  listReadings,
  saveReading,
  tarotCardsMeta,
} from "./readings";
import {
  getBirthData,
  getDiaryEntries,
  getPrefs,
  getSummary,
  getTurns,
  saveSummary,
} from "./store";
import { buildSummaryInput } from "./summary";
import {
  cardsFromState,
  getTarotState,
  saveTarotState,
  todayISO,
  type TarotSpreadState,
} from "./tarot-state";
import { buildHoroscopeInput, computeTransits } from "./transits";
import { prewarmTts } from "./tts";
import { voiceFor } from "./voice";

/** Local-calendar date of a saved reading — same rule Today uses. */
function readingDate(createdAtMillis: number): string {
  const d = new Date(createdAtMillis);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Step 1: the summary draft. Mirrors the summary view's generate():
 * same answers, same diary slice, same Nano call, same draft save —
 * including its never-clobber rule (a saved draft or approval is
 * left alone) and its Firebase gate.
 */
async function warmSummary(): Promise<void> {
  try {
    const [turns, prefs, saved] = await Promise.all([
      getTurns(),
      getPrefs(),
      getSummary(),
    ]);
    // A saved payload is left alone — never clobbered, never
    // regenerated behind the user's back.
    if (saved) return;
    const answers = turns
      .filter((t) => t.role === "answer" && (t.step ?? "open") === "open")
      .map((t) => t.text);
    // Nothing to summarize yet: the review says so on open, with no
    // loading screen either way.
    if (answers.length === 0) return;
    if (!isFirebaseConfigured()) return;
    const diary = (await getDiaryEntries(30))
      .filter((d) => d.text.trim() !== "")
      .slice(0, 5);
    const input = buildSummaryInput(answers, diary);
    const reply = prefs.localOnly
      ? await askNanoStrict(input)
      : await askNano(input, false);
    await saveSummary({
      text: reply.text,
      status: "draft",
      diaryEntriesIncluded: diary.length,
      updatedAt: Date.now(),
    });
  } catch (err) {
    // Headless generation failed: the review still generates on
    // open, exactly as before.
    console.warn("[brass-booth] entry summary warm-up skipped:", err);
  }
}

/**
 * Same-deal check: the stored spread is still the deal `cards`
 * names, so a shuffled-away warm-up result is dropped instead of
 * clobbering the fresh spread. Pure.
 */
export function isSameDeal(
  state: TarotSpreadState | null,
  cards: Card[],
): boolean {
  return (
    state !== null &&
    state.cards.length === cards.length &&
    state.cards.every(
      (c, j) => c.id === cards[j].id && c.reversed === cards[j].reversed,
    )
  );
}

/**
 * In-flight tarot generations by deal fingerprint: the interview's
 * first flip and Enter Booth share one cloud call instead of
 * doubling it. Entries clear on settle; the map is empty at rest.
 */
const tarotPregens = new Map<string, Promise<void>>();

/**
 * Deal fingerprint: today plus every card id and reversal flag.
 * Pure.
 */
function tarotDealKey(cards: Card[]): string {
  return `${todayISO()}|${cards.map((c) => `${c.id}:${c.reversed ? "r" : "u"}`).join(",")}`;
}

/**
 * Generate (and voice) the reading for `cards`: same prompt builder,
 * cloud call, and saves as the Tarot view's interpret(), plus a
 * background TTS synthesis so the plate speaks instantly. A stored
 * reading for the same deal just warms its voice; a shuffled-away
 * deal drops the result instead of clobbering the fresh spread. The
 * reveal is preserved exactly — the interview's ritual stays as
 * flipped; only the entry step completes it. Never throws.
 */
async function generateTarotReading(cards: Card[]): Promise<void> {
  try {
    const date = todayISO();
    const stored = getTarotState(date);
    if (stored && isSameDeal(stored, cards) && stored.reading) {
      void prewarmTts(stored.reading.text);
      return;
    }
    if (!isFirebaseConfigured()) return;
    const prefs = await getPrefs();
    // Cloud off: the Tarot page shows the Settings link, as before.
    if (prefs.localOnly) return;
    const [summary, birth] = await Promise.all([
      getSummary(),
      getBirthData(),
    ]);
    const approved = summary?.status === "approved" ? summary.text : null;
    const input = buildTarotInput(approved, cards, voiceFor(prefs.roast));
    const reading = await cloudGenerate(input, {
      birth,
      screen: approved ?? "",
    });
    const text = cleanGeneratedText(reading.text);
    // A shuffle mid-flight owns the table now: drop this result
    // rather than writing it into the fresh deal.
    const cur = getTarotState(date);
    if (!isSameDeal(cur, cards) || cur === null) return;
    saveTarotState({
      ...cur,
      reading: { text, model: "cloud" },
    });
    await saveReading({
      type: "tarot",
      title: `Tarot ${date}: ${cards.map((c) => cardDisplayName(c)).join(" · ")}`,
      text: reading.text,
      model: "cloud",
      inferenceSource: reading.inferenceSource,
      meta: {
        cards: tarotCardsMeta(cards),
        date,
      },
    });
    // The voice for the plate, synthesized now and replayed when the
    // reading shows — the cleaned text the plate shows. Failures just
    // mean the plate synthesizes live, as it does today.
    void prewarmTts(text);
  } catch (err) {
    // Generation failed: the Tarot page retries on mount, exactly
    // as before.
    console.warn("[brass-booth] entry tarot warm-up skipped:", err);
  }
}

/**
 * Kick off the tarot reading (text plus voice) for `cards`. The
 * interview calls this on its first card flip so generation runs
 * while the ritual — and the rest of the interview — finishes; the
 * entry step calls it too, and concurrent triggers for the same deal
 * share one run. Idempotent per deal; never rejects.
 */
export function startTarotPregeneration(cards: Card[]): Promise<void> {
  const key = tarotDealKey(cards);
  const existing = tarotPregens.get(key);
  if (existing) return existing;
  const run = generateTarotReading(cards).finally(() => {
    if (tarotPregens.get(key) === run) tarotPregens.delete(key);
  });
  tarotPregens.set(key, run);
  return run;
}

/**
 * Step 2: the picked cards' tarot reading, plus its voice. Owns the
 * deal (dealing the seeded daily draw when the interview's pick step
 * was skipped) and completes the reveal so the page opens on the
 * finished spread; the generation itself is shared with the
 * interview's early flip trigger. The restored spread keeps its
 * deck; an approved summary rides along when one exists, otherwise
 * the reading runs unprofiled (never a draft — drafts stay local).
 */
async function warmTarot(): Promise<void> {
  try {
    const date = todayISO();
    const stored = getTarotState(date);
    let cards = stored ? cardsFromState(stored) : null;
    if (!stored || !cards) {
      // No daily spread yet (the interview's pick step was skipped):
      // deal the same seeded daily draw the DRAW button deals, face
      // up with the reading to follow — the Tarot page opens on a
      // finished spread, not a draw button.
      cards = drawCards(`${getDeviceId()}:${date}`, 3);
      saveTarotState({
        date,
        deck: getDeck(),
        cards: cards.map((c) => ({ id: c.id, reversed: c.reversed })),
        revealed: [0, 1, 2],
        reading: null,
      });
    } else if (stored.reading) {
      // Already interpreted: nothing to generate. The reveal is
      // completed so the page opens on the finished spread, and the
      // voice warms so the plate speaks instantly.
      if (
        stored.revealed.length !== 3 ||
        stored.revealed.some((i, j) => i !== j)
      ) {
        saveTarotState({ ...stored, revealed: [0, 1, 2] });
      }
      void prewarmTts(stored.reading.text);
      return;
    } else if (stored.revealed.length !== 3) {
      // Picked but not fully revealed (Enter Booth mid-ritual): the
      // page opens on the whole spread, reading below.
      saveTarotState({ ...stored, revealed: [0, 1, 2] });
    }
    await startTarotPregeneration(cards);
    // The shared generation preserves the reveal (the interview must
    // not complete its ritual early); entry owns the finished spread.
    const cur = getTarotState(date);
    if (cur && isSameDeal(cur, cards) && cur.revealed.length !== 3) {
      saveTarotState({ ...cur, revealed: [0, 1, 2] });
    }
  } catch (err) {
    // Generation failed: the Tarot page retries on mount, exactly
    // as before.
    console.warn("[brass-booth] entry tarot warm-up skipped:", err);
  }
}

/**
 * Step 3: today's horoscope plus its voice. Mirrors the Today
 * view's generate(): same transits, same day-draw line, same cloud
 * call, same save — then the TTS audio is synthesized into the
 * replay cache (never played here) so the Today plate speaks
 * instantly. Runs ONLY on an approved summary: a draft awaiting
 * review is never sent anywhere.
 */
async function warmToday(): Promise<void> {
  try {
    if (!isFirebaseConfigured()) return;
    const [summary, birth, prefs] = await Promise.all([
      getSummary(),
      getBirthData(),
      getPrefs(),
    ]);
    // Privacy gate: no approved summary, no horoscope — the review
    // still awaits approval on the Today page.
    if (!summary || summary.status !== "approved") return;
    // Cloud off: the Today page shows the Settings link, as before.
    if (prefs.localOnly) return;
    const date = todayISO();
    // This morning's reading already saved: nothing to do.
    const recent = await listReadings("horoscope", 4);
    if (recent.some((r) => readingDate(r.createdAtMillis) === date)) return;
    const transit = computeTransits(new Date());
    const cast = getDayDraw(date);
    const input = buildHoroscopeInput(
      summary.text,
      transit,
      date,
      voiceFor(prefs.roast),
      cast ? drawNote(cast) : undefined,
    );
    const reading = await cloudGenerate(input, {
      birth,
      screen: summary.text,
    });
    await saveReading({
      type: "horoscope",
      title: `Horoscope ${date}`,
      text: reading.text,
      model: "cloud",
      inferenceSource: reading.inferenceSource,
      meta: {
        moon: transit.moonPhaseName,
        ...(cast ? { rune: cast.runeId, crystal: cast.crystalId } : {}),
      },
    });
    // The voice for the plate, synthesized now and replayed when
    // Today opens — the cleaned text the plate shows, so the
    // sentence glow tracks exactly what he says. Failures just mean
    // Today synthesizes live, as it does today.
    void prewarmTts(cleanGeneratedText(reading.text));
  } catch (err) {
    // Generation failed: the Today page generates on open, exactly
    // as before.
    console.warn("[brass-booth] entry today warm-up skipped:", err);
  }
}

async function runEntryWarmup(): Promise<void> {
  // Sequential: one AI call at a time, summary first so the review
  // is the first thing ready. The tarot gate resolves once the tarot
  // step settles so the Tarot page's pickup never waits for the
  // horoscope (and its voice) behind it.
  let resolveTarot!: () => void;
  tarotGate = new Promise<void>((res) => {
    resolveTarot = res;
  });
  try {
    await warmSummary();
    await warmTarot();
  } finally {
    resolveTarot();
  }
  await warmToday();
}

// One shared run: concurrent Enter Booth presses (and the Tarot
// page's pickup below) share it instead of doubling cloud calls.
let currentRun: Promise<void> | null = null;
// Resolves when the shared run's tarot step settles; null at rest,
// when the gate stands open. The horoscope step runs behind it and
// never holds the Tarot page.
let tarotGate: Promise<void> | null = null;

/**
 * Kick off the entry pipeline in the background. Idempotent while a
 * run is in flight — every caller shares it. Never rejects.
 */
export function startEntryWarmup(): Promise<void> {
  if (!currentRun) {
    currentRun = runEntryWarmup()
      .catch((err) => {
        console.warn("[brass-booth] entry warm-up failed:", err);
      })
      .finally(() => {
        currentRun = null;
        tarotGate = null;
      });
  }
  return currentRun;
}

/**
 * Tarot-page pickup: today's stored spread once the tarot reading
 * has settled — the shared run's tarot step, a flip generation
 * still in flight, or nothing when neither is running. Never waits
 * for the summary or the horoscope: the reading shows the moment
 * its own text lands. Resolves immediately when no warm-up is
 * running.
 */
export async function awaitTarotWarmup(): Promise<TarotSpreadState | null> {
  if (tarotGate) {
    try {
      await tarotGate;
    } catch {
      // The gate never rejects; defensive only.
    }
  }
  const pregen = [...tarotPregens.values()];
  if (pregen.length > 0) {
    try {
      await Promise.all(pregen);
    } catch {
      // startTarotPregeneration never rejects; defensive only.
    }
  }
  return getTarotState(todayISO());
}

/** @internal */
export function __resetEntryWarmupForTests(): void {
  currentRun = null;
  tarotGate = null;
  tarotPregens.clear();
}
