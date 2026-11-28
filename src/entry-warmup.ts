/**
 * Entry warm-up: background pre-generation kicked off by Enter Booth.
 *
 * While the seeker lands on the Tarot page, three things generate
 * without a tap and without a loading screen on their tabs:
 *
 * 1. The summary draft — so the Today page's review shows already
 *    written (never clobbered, never regenerated behind the user).
 * 2. The picked cards' tarot reading — so the Tarot page opens with
 *    its reading already on it. The interview's daily spread is
 *    reused; when none was dealt yet, the same seeded daily draw the
 *    DRAW button deals is dealt here.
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
 * Step 2: the picked cards' tarot reading. Mirrors the Tarot view's
 * interpret(): same prompt builder, same cloud call, same saves —
 * plus the deal the warm-up owns. The restored spread keeps its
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
      // completed so the page opens on the finished spread.
      if (
        stored.revealed.length !== 3 ||
        stored.revealed.some((i, j) => i !== j)
      ) {
        saveTarotState({ ...stored, revealed: [0, 1, 2] });
      }
      return;
    } else if (stored.revealed.length !== 3) {
      // Picked but not fully revealed (Enter Booth mid-ritual): the
      // page opens on the whole spread, reading below.
      saveTarotState({ ...stored, revealed: [0, 1, 2] });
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
      revealed: [0, 1, 2],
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
  // is the first thing ready.
  await warmSummary();
  await warmTarot();
  await warmToday();
}

// One shared run: concurrent Enter Booth presses (and the Tarot
// page's pickup below) share it instead of doubling cloud calls.
let currentRun: Promise<void> | null = null;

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
      });
  }
  return currentRun;
}

/**
 * Tarot-page pickup: today's stored spread once any in-flight
 * warm-up settles — the Tarot view renders a warmed reading from
 * this instead of flashing its loading line and firing a second
 * cloud call. Resolves immediately when no warm-up is running.
 */
export async function awaitTarotWarmup(): Promise<TarotSpreadState | null> {
  if (currentRun) {
    try {
      await currentRun;
    } catch {
      // startEntryWarmup never rejects; defensive only.
    }
  }
  return getTarotState(todayISO());
}

/** @internal */
export function __resetEntryWarmupForTests(): void {
  currentRun = null;
}
