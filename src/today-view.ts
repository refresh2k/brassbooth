/**
 * Step 4 Today screen: daily horoscope (cloud, from the approved
 * summary + computed transits), moon phase, transit note, history.
 */
import { assertCloudAllowed, cloudGenerate, friendlyCloudError } from "./cloud";
import { cleanGeneratedText } from "./clean-text";
import {
  isRoughReading,
  recommendRemedy,
  suggestionLine,
} from "./data/crystals-herbs";
import { drawNote, getDayDraw } from "./data/runes";
import { isFirebaseConfigured } from "./firebase";
import { listReadings, saveReading, type Reading } from "./readings";
import {
  mountSpeechHighlight,
  renderSpokenSentences,
  sentenceWeights,
} from "./speech-highlight";
import { getBirthData, getPrefs, getSummary } from "./store";
import { mountSummaryView } from "./summary-view";
import { buildHoroscopeInput, computeTransits, transitNote } from "./transits";
import { mountTtsControl } from "./tts-control";
import { speechProgress } from "./tts";
import { voiceFor } from "./voice";

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function readingDate(r: Reading): string {
  const d = new Date(r.createdAtMillis);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function mountTodayView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Daily horoscope</p>
    <h1>Today</h1>
    <p class="lede ephemeris-readout" id="transit-lede">Computing today's sky…</p>
  </header>

  <div id="today-gate"></div>

  <section class="panel hidden" id="today-main" aria-label="Daily horoscope">
    <h2 id="today-title">Horoscope</h2>
    <p><span id="today-badge"></span></p>
    <div class="reading" id="today-text"></div>
    <div id="tts-slot"></div>
    <p class="day-draw" id="today-draw"></p>
    <p class="booth-pick" id="today-pick"></p>
    <div class="row" id="btn-row">
      <button type="button" class="gold" id="btn-generate">Generate today's reading</button>
      <button type="button" class="ghost hidden" id="btn-regen">Regenerate</button>
    </div>
    <p class="form-error" id="today-error" role="alert"></p>
  </section>

  <section class="panel hidden" id="today-history" aria-labelledby="h-hist">
    <h2 id="h-hist">Past readings</h2>
    <ul id="history-list" class="diary-list"></ul>
    <p class="history-more hidden" id="history-more"><a class="ghost-link" href="#/calendar">See all past readings in the calendar</a></p>
  </section>
  `;

  const gate = root.querySelector("#today-gate")!;
  const main = root.querySelector("#today-main")!;
  const lede = root.querySelector("#transit-lede")!;
  const title = root.querySelector("#today-title")!;
  const badge = root.querySelector("#today-badge")!;
  const text = root.querySelector<HTMLElement>("#today-text")!;
  const drawLine = root.querySelector("#today-draw")!;
  const pickLine = root.querySelector("#today-pick")!;
  const btnRow = root.querySelector("#btn-row")!;
  const btnGenerate = root.querySelector<HTMLButtonElement>("#btn-generate")!;
  const btnRegen = root.querySelector<HTMLButtonElement>("#btn-regen")!;
  const errBox = root.querySelector("#today-error")!;
  const historyPanel = root.querySelector("#today-history")!;
  const historyList = root.querySelector("#history-list")!;
  const historyMore = root.querySelector("#history-more")!;
  let lastReading = "";
  const tts = mountTtsControl(root.querySelector("#tts-slot")!, {
    getText: () => lastReading,
  });
  // Sentence glow: while the Brassmaster reads the horoscope, the
  // sentence he is saying lights up on the plate.
  let highlightWeights: number[] = [];
  mountSpeechHighlight(
    text,
    () => [...text.querySelectorAll(".s")],
    () => highlightWeights,
    speechProgress,
  );

  const transit = computeTransits(new Date());
  lede.textContent =
    `☽ ${(transit.moonIllumination * 100).toFixed(0)}% illuminated · ` +
    transitNote(transit);

  let busy = false;

  function showReading(r: Reading): void {
    // Stale landing: the reading finished after the seeker left for
    // another tab (routes share one #view, so only the plate's own
    // connection proves this mount is still up). Say nothing — the
    // shared voice would otherwise read this horoscope over the new
    // tab, and the Oracle stage would animate for it.
    if (!text.isConnected) return;
    title.textContent = `Horoscope · ${readingDate(r)}`;
    badge.innerHTML = `<span class="badge badge--in-cloud sm">IN_CLOUD</span>`;
    const clean = cleanGeneratedText(r.text);
    highlightWeights = sentenceWeights(renderSpokenSentences(text, clean));
    // Rune-pouch tie-in: today's cast rides under the reading.
    const stored = getDayDraw(readingDate(r));
    drawLine.textContent = stored ? `Today's cast — ${drawNote(stored)}` : "";
    // Crystals & herbs tie-ins: every daily post carries a
    // suggestion; rough readings get the stronger callout.
    const remedy = recommendRemedy(r.text);
    pickLine.textContent = isRoughReading(r.text)
      ? `Rough skies — the Booth recommends: ${suggestionLine(remedy)}`
      : `Booth suggestion: ${suggestionLine(remedy)}`;
    btnGenerate.classList.add("hidden");
    btnRegen.classList.remove("hidden");
    // The Brassmaster reads the fortune aloud — the cleaned text
    // on the plate, so the sentence glow tracks exactly what he says.
    // Fire-and-forget: TTS failures never touch the text above.
    lastReading = clean;
    tts.speak(clean);
  }

  function renderHistory(items: Reading[]): void {
    historyList.replaceChildren();
    if (items.length === 0) return;
    historyPanel.classList.remove("hidden");
    // The plate shows only the last three — the calendar holds them all.
    for (const r of items.slice(0, 3)) {
      const li = document.createElement("li");
      li.className = "diary-item";
      const head = document.createElement("button");
      head.type = "button";
      head.className = "diary-head";
      head.textContent = `${readingDate(r)} — ${cleanGeneratedText(r.text).slice(0, 80)}…`;
      const body = document.createElement("div");
      body.className = "diary-body";
      body.hidden = true;
      const full = document.createElement("p");
      full.textContent = cleanGeneratedText(r.text);
      const view = document.createElement("button");
      view.type = "button";
      view.className = "ghost";
      view.textContent = "Read this one";
      view.addEventListener("click", () => showReading(r));
      body.append(full, view);
      head.addEventListener("click", () => {
        body.hidden = !body.hidden;
      });
      li.append(head, body);
      historyList.append(li);
    }
    historyMore.classList.toggle("hidden", items.length <= 3);
  }

  async function generate(): Promise<void> {
    if (busy) return;
    busy = true;
    errBox.textContent = "";
    btnGenerate.disabled = true;
    btnRegen.disabled = true;
    text.textContent = "Reading the sky…";
    try {
      await assertCloudAllowed();
      const [summary, birth, prefs] = await Promise.all([
        getSummary(),
        getBirthData(),
        getPrefs(),
      ]);
      if (!summary || summary.status !== "approved") {
        errBox.textContent = "Approve your summary first.";
        text.textContent = "";
        return;
      }
      const cast = getDayDraw(todayISO());
      const input = buildHoroscopeInput(
        summary.text,
        transit,
        todayISO(),
        voiceFor(prefs.roast),
        cast ? drawNote(cast) : undefined,
      );
      const reading = await cloudGenerate(input, {
        birth,
        screen: summary.text,
      });
      const saved: Reading = {
        id: "",
        type: "horoscope",
        title: `Horoscope ${todayISO()}`,
        text: reading.text,
        model: "cloud",
        inferenceSource: reading.inferenceSource,
        meta: {
          moon: transit.moonPhaseName,
          ...(cast ? { rune: cast.runeId, crystal: cast.crystalId } : {}),
        },
        createdAtMillis: Date.now(),
      };
      saved.id = await saveReading(saved);
      showReading(saved);
      void listReadings("horoscope", 4).then(renderHistory);
    } catch (err) {
      text.textContent = "";
      errBox.textContent =
        friendlyCloudError(err);
    } finally {
      busy = false;
      btnGenerate.disabled = false;
      btnRegen.disabled = false;
    }
  }

  btnGenerate.addEventListener("click", () => void generate());
  btnRegen.addEventListener("click", () => void generate());

  void (async () => {
    if (!isFirebaseConfigured()) {
      gate.innerHTML = `<section class="panel"><p>Readings aren't available right now — check Settings.</p></section>`;
      return;
    }
    const [summary, prefs] = await Promise.all([getSummary(), getPrefs()]);
    if (!root.isConnected) return;
    if (!summary || summary.status !== "approved") {
      mountSummaryView(root, {
        onApproved: () => mountTodayView(root),
      });
      return;
    }
    gate.replaceChildren();
    main.classList.remove("hidden");
    const cloudOn = !prefs.localOnly;
    if (cloudOn) {
      // Cloud mode: no buttons — the reading generates itself.
      btnRow.classList.add("hidden");
    } else {
      btnRow.innerHTML =
        `<a class="ghost-link" href="#/settings">Allow online readings</a>`;
    }
    try {
      const history = await listReadings("horoscope", 4);
      const todays = history.find((r) => readingDate(r) === todayISO());
      if (todays) showReading(todays);
      else if (cloudOn) void generate();
      renderHistory(history);
    } catch (err) {
      console.warn("[brass-booth] reading history unavailable:", err);
      errBox.textContent = "Past readings aren't available right now.";
    }
  })();
}
