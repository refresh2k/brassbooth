/**
 * Settings screen: device status, cloud mode, fortune voice, the
 * local-data export, and booth reset. Cloud mode off is Strict mode:
 * everything stays on this device and cloud calls are refused.
 */
import { checkNanoAvailability } from "./nano";
import { mountVoiceToggle } from "./voice-toggle";
import {
  clearAllLocalData,
  clearSummary,
  clearTurns,
  getBirthData,
  getBirthMoment,
  getDiaryEntries,
  getPrefs,
  getSummary,
  getTurns,
  savePrefs,
} from "./store";
import { clearDeviceId } from "./readings";
import { clearDayDraw } from "./data/runes";
import { clearTarotState } from "./tarot-state";
import { DECKS, getDeck, setDeck, type DeckId } from "./decks";
import { preloadDeck } from "./preload";
import { applyTheme, getTheme, setTheme, THEMES, type ThemeId } from "./theme";

export function mountSettingsView(
  root: HTMLElement,
  opts: { onReset?: () => void; onResetInterview?: () => void } = {},
): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Your booth · your rules</p>
    <h1>Settings</h1>
    <p class="lede">How readings work, the Brassmaster's voice,
    and everything stored on this device.</p>
    <div class="badges">
      <span id="badge-nano" class="badge badge--checking">Checking…</span>
    </div>
  </header>

  <section class="panel" aria-labelledby="h-device">
    <h2 id="h-device">How readings work</h2>
    <p id="nano-note">Readings are written by the Booth's own model,
    reached through this site. There is nothing to download and no
    account to make. Your birth data stays on this device.</p>
    <div class="row">
      <a class="ghost-link" href="#/setup">How readings work</a>
    </div>
  </section>

  <section class="panel" aria-labelledby="h-cloud">
    <h2 id="h-cloud">Where readings are written</h2>
    <p>On: readings are written by the Booth's own model, reached
    through this site. Off: readings are only made when they can stay
    on this device, and some readings will not run in that mode.</p>
    <label class="toggle">
      <input type="checkbox" id="cloud-mode" />
      <span>Use the Booth's model through this site</span>
    </label>
    <p class="toggle-note" id="cloud-note"></p>
  </section>

  <section class="panel" aria-labelledby="h-voice">
    <h2 id="h-voice">Fortune voice</h2>
    <p>Normal is warm and playful. Roast is funny and a little
    sharp — your choice. Applies to your next reading and stays on
    until you change it.</p>
    <div id="voice-mount"></div>
    <p>Roast: the Brassmaster teases you while he reads — funny, a
    little mean, but the reading still lands. Normal is the kind
    version.</p>
  </section>

  <section class="panel" aria-labelledby="h-style">
    <h2 id="h-style">Booth style</h2>
    <p>Three looks for the whole booth — same layout, different colors.</p>
    <div class="form-grid">
      <label class="span">Style
        <select id="theme-select" aria-label="Booth style"></select>
      </label>
    </div>
    <p class="picker-blurb" id="theme-blurb"></p>
  </section>

  <section class="panel" aria-labelledby="h-deck">
    <h2 id="h-deck">Tarot deck</h2>
    <p>Three full 78-card decks for the Tarot page. Applies to the
    next fresh draw — a spread already drawn today keeps the deck it
    was drawn with.</p>
    <div class="form-grid">
      <label class="span">Deck
        <select id="settings-deck-select" aria-label="Choose a deck"></select>
      </label>
    </div>
    <p class="picker-blurb" id="settings-deck-blurb"></p>
    <p>The deck choice is only the artwork — every deck has the same
    78 cards, and the readings come out the same.</p>
  </section>

  <section class="panel" aria-labelledby="h-export">
    <h2 id="h-export">Your data on this device</h2>
    <p>Birth data, interview answers, diary entries, and preferences
    live here and nowhere else. Look it over, or take it with you.</p>
    <ul id="export-list"></ul>
    <details id="export-preview-wrap">
      <summary>Preview the export file</summary>
      <pre class="output" id="export-preview">Loading…</pre>
    </details>
    <div class="row">
      <button type="button" class="gold" id="btn-export">Export my data</button>
    </div>
    <p class="form-error" id="export-error" role="alert"></p>
  </section>

  <aside class="privacy-note">
    <strong>Privacy rule.</strong> Birth data, interview answers, and diary
    entries never leave the device. Only a summary you approve is sent
    to the Booth's model.
  </aside>

  <section class="panel" aria-labelledby="h-reset-interview">
    <h2 id="h-reset-interview">Reset interview</h2>
    <p>Clears only your interview answers and summary on this device —
    nothing else. Birth data, diary entries, reading history, daily
    tarot and rune draws, custom card back, and preferences stay put —
    and takes you back to the interview, so you can answer again.</p>
    <div class="row">
      <button id="btn-reset-interview" type="button" class="ghost">Reset interview</button>
    </div>
  </section>

  <section class="panel" aria-labelledby="h-reset">
    <h2 id="h-reset">Reset booth</h2>
    <p>Clears all saved data on this device — birth data, interview
    answers, approved summary, diary entries, reading history, daily
    tarot and rune draws, custom card back, and preferences — and
    takes you back to the start, so you can set the Booth up again.</p>
    <div class="row">
      <button id="btn-reset" type="button" class="ghost">Reset booth</button>
    </div>
  </section>

  <footer>The Brass Booth</footer>
  `;

  const nanoBadge = root.querySelector("#badge-nano")!;
  const nanoNote = root.querySelector("#nano-note")!;

  function renderNanoReport(report: Awaited<ReturnType<typeof checkNanoAvailability>>): void {
    // Machine detail stays in the log — the panel shows one plain sentence.
    console.debug("[brass-booth] readings check:", report.detail);
    nanoBadge.className = "badge badge--in-cloud-fallback";
    nanoBadge.textContent = "Through this site";
    nanoNote.textContent =
      "Readings are written by the Booth's own model, reached through this site. There is nothing to download and no account to make. Your birth data stays on this device.";
  }

  void checkNanoAvailability().then(renderNanoReport);

  mountVoiceToggle(root.querySelector("#voice-mount")!);

  // Booth style picker: a dropdown listing every theme, same
  // persisted pattern as the deck picker. The current theme's
  // blurb shows under the select. The style applies live; no
  // re-mount, no state lost.
  let theme: ThemeId = getTheme();
  // The export section below renders the style once at mount; this
  // hook refreshes it (row + JSON + preview) on every live switch so
  // the page bottom never shows the previous style. Same for the
  // deck row one hook below.
  let refreshExportedStyle: (() => void) | null = null;
  let refreshExportedDeck: (() => void) | null = null;
  const themeSelect =
    root.querySelector<HTMLSelectElement>("#theme-select")!;
  const themeBlurb = root.querySelector("#theme-blurb")!;
  for (const t of THEMES) {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = t.name;
    themeSelect.append(opt);
  }
  themeSelect.value = theme;
  themeBlurb.textContent =
    THEMES.find((t) => t.id === theme)?.blurb ?? "";
  themeSelect.addEventListener("change", () => {
    const id = themeSelect.value as ThemeId;
    if (theme === id) return;
    theme = id;
    setTheme(theme);
    applyTheme(theme);
    themeBlurb.textContent =
      THEMES.find((t) => t.id === theme)?.blurb ?? "";
    refreshExportedStyle?.();
  });

  // Tarot deck picker: the same three decks and the same stored
  // preference the Tarot page used to carry, as a native select
  // like the style picker above, so the phone draws the popup.
  // Changing it persists, preloads the new deck's art, refreshes
  // the card-back thumb below (it shows this deck's back), and
  // applies to the next fresh draw — a spread already drawn today
  // keeps the deck it was drawn with.
  let deck: DeckId = getDeck();
  const deckSelect =
    root.querySelector<HTMLSelectElement>("#settings-deck-select")!;
  const deckBlurb = root.querySelector("#settings-deck-blurb")!;
  for (const d of DECKS) {
    const opt = document.createElement("option");
    opt.value = d.id;
    opt.textContent = d.name;
    opt.disabled = !d.selectable;
    deckSelect.append(opt);
  }
  deckSelect.value = deck;
  deckBlurb.textContent =
    DECKS.find((d) => d.id === deck)?.blurb ?? "";
  deckSelect.addEventListener("change", () => {
    deck = deckSelect.value as DeckId;
    setDeck(deck);
    deckBlurb.textContent =
      DECKS.find((d) => d.id === deck)?.blurb ?? "";
    preloadDeck(deck);
    refreshExportedDeck?.();
  });

  // Cloud mode is Strict inverted: checked means localOnly is false.
  const cloudToggle = root.querySelector<HTMLInputElement>("#cloud-mode")!;
  const cloudNote = root.querySelector("#cloud-note")!;
  function updateCloudNote(): void {
    cloudNote.textContent = cloudToggle.checked
      ? "On: readings are written by the Booth's model through this site."
      : "Off: readings are only made when they can stay on this device.";
  }
  cloudToggle.addEventListener("change", () => {
    updateCloudNote();
    void getPrefs().then((prefs) =>
      savePrefs({ ...prefs, localOnly: !cloudToggle.checked }),
    );
  });
  void getPrefs().then((prefs) => {
    cloudToggle.checked = !prefs.localOnly;
    updateCloudNote();
  });

  const exportList = root.querySelector("#export-list")!;
  const exportPreview = root.querySelector("#export-preview")!;
  const exportError = root.querySelector("#export-error")!;
  let exportText = "";

  function row(label: string, value: string): HTMLLIElement {
    const li = document.createElement("li");
    li.textContent = `${label}: ${value}`;
    exportList.append(li);
    return li;
  }

  /** Storage slugs never reach the rows — look up the display names. */
  function deckDisplayName(id: string): string {
    return DECKS.find((d) => d.id === id)?.name ?? id;
  }

  function themeDisplayName(id: string): string {
    return THEMES.find((t) => t.id === id)?.name ?? id;
  }

  /** The preview mirrors the rows above it — never the raw document. */
  function refreshPreview(): void {
    const lines: string[] = [];
    exportList.querySelectorAll("li").forEach((li) => {
      lines.push(li.textContent ?? "");
    });
    exportPreview.textContent = lines.join("\n");
  }

  void (async () => {
    try {
      const [moment, birth, turns, summary, diary, prefs] = await Promise.all([
        getBirthMoment(),
        getBirthData(),
        getTurns(),
        getSummary(),
        getDiaryEntries(1000),
        getPrefs(),
      ]);
      const doc = {
        exportedAt: new Date().toISOString(),
        app: "The Brass Booth",
        birthMoment: moment,
        birthData: birth,
        interviewTurns: turns,
        summary,
        diary,
        prefs,
        deck: getDeck(),
        theme: getTheme(),
      };
      exportText = JSON.stringify(doc, null, 2);
      const answers = turns.filter((t) => t.role === "answer").length;
      row("Date and time of birth", moment ? `${moment.dateISO} ${moment.timeHHMM}` : "none yet");
      row("Birth data", birth ? birth.placeLabel : "none yet");
      row("Interview answers", String(answers));
      row(
        "Summary",
        summary
          ? `${summary.status === "approved" ? "Approved" : "Not yet approved"} · ${summary.text.slice(0, 60)}…`
          : "none yet",
      );
      row("Diary entries", String(diary.length));
      row(
        "Preferences",
        `Cloud ${prefs.localOnly ? "off" : "on"} · Voice: ${prefs.roast ? "Roast" : "Normal"}`,
      );
      const deckRow = row("Deck", deckDisplayName(getDeck()));
      const styleRow = row("Style", themeDisplayName(getTheme()));
      refreshPreview();
      // Live style switches rewrite the exported style in place. A
      // switch before this load finishes needs no refresh: the rows
      // above already read the persisted new value. Same for deck.
      refreshExportedStyle = () => {
        doc.theme = theme;
        exportText = JSON.stringify(doc, null, 2);
        styleRow.textContent = `Style: ${themeDisplayName(theme)}`;
        exportPreview.textContent = [...exportList.querySelectorAll("li")]
          .map((li) => li.textContent ?? "")
          .join("\n");
      };
      refreshExportedDeck = () => {
        doc.deck = deck;
        exportText = JSON.stringify(doc, null, 2);
        deckRow.textContent = `Deck: ${deckDisplayName(deck)}`;
        exportPreview.textContent = [...exportList.querySelectorAll("li")]
          .map((li) => li.textContent ?? "")
          .join("\n");
      };
    } catch (err) {
      console.warn("[brass-booth] couldn't read local data:", err);
      exportError.textContent = "Couldn't read your saved data — try again.";
      exportPreview.textContent = "";
    }
  })();

  root.querySelector("#btn-export")!.addEventListener("click", () => {
    if (!exportText) return;
    exportError.textContent = "";
    try {
      const blob = new Blob([exportText], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `brass-booth-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      console.warn("[brass-booth] export failed:", err);
      exportError.textContent = "Export didn't work — try again.";
    }
  });

  const resetButton = root.querySelector<HTMLButtonElement>("#btn-reset")!;
  let resetArmed = false;
  resetButton.addEventListener("click", () => {
    if (!resetArmed) {
      resetArmed = true;
      resetButton.textContent = "Tap again to confirm reset";
      return;
    }
    resetButton.disabled = true;
    resetButton.textContent = "Resetting…";
    void resetBoothData().then(() => {
      if (opts.onReset) opts.onReset();
    });
  });

  const resetInterviewButton =
    root.querySelector<HTMLButtonElement>("#btn-reset-interview")!;
  let resetInterviewArmed = false;
  resetInterviewButton.addEventListener("click", () => {
    if (!resetInterviewArmed) {
      resetInterviewArmed = true;
      resetInterviewButton.textContent = "Tap again to confirm reset";
      return;
    }
    resetInterviewButton.disabled = true;
    resetInterviewButton.textContent = "Resetting…";
    void resetInterviewData().then(() => {
      if (opts.onResetInterview) opts.onResetInterview();
    });
  });
}

/**
 * Clear only the interview answers (all turns) and the summary,
 * leaving birth data, diary, prefs, and everything else untouched.
 */
export async function resetInterviewData(): Promise<void> {
  await clearTurns();
  await clearSummary();
}

/**
 * Clear every piece of saved booth data on this device: all IndexedDB
 * stores (birth moment & data, interview turns, summary, diary, prefs,
 * custom card back), the device
 * reading-history id, daily tarot & rune draws, and all remaining
 * localStorage preferences.
 */
export async function resetBoothData(): Promise<void> {
  await clearAllLocalData();
  clearDeviceId();
  clearDayDraw();
  clearTarotState();
  try {
    localStorage.clear();
  } catch {
    // ignore
  }
  if (typeof document !== "undefined") {
    applyTheme(getTheme());
  }
}
