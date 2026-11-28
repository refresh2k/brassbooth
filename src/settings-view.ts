/**
 * Settings screen: device status, cloud mode, fortune voice, the
 * local-data export, and booth reset. Cloud mode off is Strict mode:
 * everything stays on this device and cloud calls are refused.
 */
import { checkNanoAvailability } from "./nano";
import { mountVoiceToggle } from "./voice-toggle";
import {
  backSrc,
  CARD_BACK_PROMPT_MAX,
  tryGeneratePreview,
} from "./card-back";
import {
  clearAllLocalData,
  clearSummary,
  clearTurns,
  deleteCustomBackImage,
  getActiveBack,
  getBirthData,
  getBirthMoment,
  getCustomBackImage,
  getDiaryEntries,
  getPrefs,
  getSummary,
  getTurns,
  saveCustomBackImage,
  savePrefs,
  setActiveBack,
  type ActiveBack,
} from "./store";
import { clearDeviceId } from "./readings";
import { clearTtsCache } from "./tts-cache";
import { clearDayDraw } from "./data/runes";
import { clearTarotState } from "./tarot-state";
import { DECKS, getDeck, setDeck, type DeckId } from "./decks";
import { preloadDeck } from "./preload";
import { fitFrameToImage } from "./card-fit";
import { applyTheme, getTheme, setTheme, THEMES, type ThemeId } from "./theme";

export function mountSettingsView(
  root: HTMLElement,
  opts: { onReset?: () => void; onResetInterview?: () => void } = {},
): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Your booth · your rules</p>
    <h1>Settings</h1>
    <p class="lede">Device status, cloud mode, the Brassmaster's voice,
    and everything stored on this device.</p>
    <div class="badges">
      <span id="badge-nano" class="badge badge--checking">Checking…</span>
    </div>
  </header>

  <section class="panel" aria-labelledby="h-device">
    <h2 id="h-device">Private readings</h2>
    <p id="nano-note">Checking whether this device can create readings privately…</p>
    <div class="row">
      <a class="ghost-link" href="#/setup">Set up local AI</a>
    </div>
  </section>

  <section class="panel" aria-labelledby="h-cloud">
    <h2 id="h-cloud">Cloud mode</h2>
    <p>On: readings are created in the cloud. Off: everything stays
    on this device. Some features need a device that can run readings
    privately — otherwise they'll ask you to turn cloud mode on.</p>
    <label class="toggle">
      <input type="checkbox" id="cloud-mode" />
      <span>Cloud mode</span>
    </label>
    <p class="toggle-note" id="cloud-note"></p>
  </section>

  <section class="panel" aria-labelledby="h-voice">
    <h2 id="h-voice">Fortune voice</h2>
    <p>Normal is warm and playful. Roast is funny and a little
    sharp — your choice. Applies to your next reading and stays on
    until you change it.</p>
    <div id="voice-mount"></div>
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
  </section>

  <section class="panel" aria-labelledby="h-cardback">
    <h2 id="h-cardback">Card back</h2>
    <p>Describe the card back you want and the Booth will make it
    for you. A saved custom back replaces the deck backs everywhere.</p>
    <div class="card-back-current">
      <img id="card-back-current" alt="Current card back" />
      <p class="card-back-state" id="card-back-state">Loading…</p>
    </div>
    <label class="card-back-label" for="card-back-prompt">Describe your card back…</label>
    <input id="card-back-prompt" type="text" autocomplete="off"
      placeholder="Describe your card back…" maxlength="${CARD_BACK_PROMPT_MAX}" />
    <div class="row">
      <button type="button" class="gold" id="btn-card-back-generate">Generate</button>
    </div>
    <div id="card-back-preview-wrap" class="hidden">
      <img id="card-back-preview" alt="Generated card back preview" />
      <div class="row">
        <button type="button" class="gold" id="btn-card-back-use">Use this back</button>
        <button type="button" class="ghost" id="btn-card-back-regen">Regenerate</button>
        <button type="button" class="ghost" id="btn-card-back-discard">Discard</button>
      </div>
    </div>
    <div class="row hidden" id="card-back-saved-row">
      <button type="button" class="ghost hidden" id="btn-card-back-custom">Use custom back</button>
      <button type="button" class="ghost hidden" id="btn-card-back-deck">Use deck back instead</button>
      <button type="button" class="ghost hidden" id="btn-card-back-delete">Delete custom back</button>
    </div>
    <p class="form-error" id="card-back-error" role="alert"></p>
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
    entries never leave the device. Only a user-approved summary goes to the cloud.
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
    console.debug("[brass-booth] private-readings check:", report.detail);
    if (report.status === "available") {
      nanoBadge.className = "badge badge--on-device";
      nanoBadge.textContent = "On this device";
      nanoNote.textContent = "Your device can create readings privately.";
    } else if (report.status === "downloadable") {
      nanoBadge.className = "badge badge--checking";
      nanoBadge.textContent = "Downloading…";
      nanoNote.textContent =
        "Your device is downloading what it needs to create readings privately — readings use the cloud until it's ready.";
    } else {
      nanoBadge.className = "badge badge--in-cloud-fallback";
      nanoBadge.textContent = "Using the cloud";
      nanoNote.textContent =
        "This device can't create readings privately, so readings are created in the cloud instead.";
    }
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
    refreshBackThumb();
    renderBackSection();
    refreshExportedDeck?.();
  });

  // Cloud mode is Strict inverted: checked means localOnly is false.
  const cloudToggle = root.querySelector<HTMLInputElement>("#cloud-mode")!;
  const cloudNote = root.querySelector("#cloud-note")!;
  function updateCloudNote(): void {
    cloudNote.textContent = cloudToggle.checked
      ? "On: readings generate in the cloud."
      : "Off: everything stays on this device. Turn cloud mode on to get cloud readings.";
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

  // Custom card back: describe → generate → preview (use /
  // regenerate / discard); a saved custom back toggles against the
  // deck back and can be deleted. Generation never touches stored
  // state — only "Use this back" writes — so a failure changes
  // nothing and the section just shows the plain error.
  const backCurrent = root.querySelector<HTMLImageElement>("#card-back-current")!;
  const backState = root.querySelector("#card-back-state")!;
  const backPrompt = root.querySelector<HTMLInputElement>("#card-back-prompt")!;
  const btnGenerate = root.querySelector<HTMLButtonElement>("#btn-card-back-generate")!;
  const previewWrap = root.querySelector("#card-back-preview-wrap")!;
  const backPreview = root.querySelector<HTMLImageElement>("#card-back-preview")!;
  const btnUse = root.querySelector<HTMLButtonElement>("#btn-card-back-use")!;
  const btnRegen = root.querySelector<HTMLButtonElement>("#btn-card-back-regen")!;
  const btnDiscard = root.querySelector<HTMLButtonElement>("#btn-card-back-discard")!;
  const savedRow = root.querySelector("#card-back-saved-row")!;
  const btnCustom = root.querySelector<HTMLButtonElement>("#btn-card-back-custom")!;
  const btnDeck = root.querySelector<HTMLButtonElement>("#btn-card-back-deck")!;
  const btnDelete = root.querySelector<HTMLButtonElement>("#btn-card-back-delete")!;
  const backError = root.querySelector("#card-back-error")!;

  let backActive: ActiveBack = "deck";
  let backSaved: string | null = null;
  let backPreviewUrl: string | null = null;
  let backBusy = false;

  function deckName(): string {
    return DECKS.find((d) => d.id === getDeck())?.name ?? "deck";
  }

  function renderBackSection(): void {
    backState.textContent =
      backActive === "custom" && backSaved
        ? "Custom back — showing everywhere."
        : `Deck back — ${deckName()}.`;
    previewWrap.classList.toggle("hidden", backPreviewUrl === null);
    if (backPreviewUrl) {
      backPreview.src = backPreviewUrl;
      // No-crop thumb: sync to the generated image's exact aspect.
      fitFrameToImage(backPreview, backPreview);
    }
    const hasSaved = backSaved !== null;
    savedRow.classList.toggle("hidden", !hasSaved);
    btnCustom.classList.toggle("hidden", !(hasSaved && backActive !== "custom"));
    btnDeck.classList.toggle("hidden", !(hasSaved && backActive === "custom"));
    btnDelete.classList.toggle("hidden", !hasSaved);
    const canGenerate = !backBusy && backPrompt.value.trim().length > 0;
    btnGenerate.disabled = !canGenerate;
    btnGenerate.textContent = backBusy ? "Generating…" : "Generate";
    btnRegen.disabled = backBusy;
    btnUse.disabled = backBusy;
    btnDiscard.disabled = backBusy;
  }

  function refreshBackThumb(): void {
    const deck = getDeck();
    void backSrc(deck).then((src) => {
      if (!root.isConnected) return;
      backCurrent.src = src;
      // No-crop thumb: sync to the shown back's exact aspect.
      fitFrameToImage(backCurrent, backCurrent);
    });
  }

  // One generation per tap: the busy flag is set synchronously in the
  // handler, so a double-tap cannot fire a second request.
  async function runGeneration(): Promise<void> {
    if (backBusy) return;
    const description = backPrompt.value.trim();
    if (!description) {
      backError.textContent = "Describe your card back first.";
      return;
    }
    backBusy = true;
    backError.textContent = "";
    renderBackSection();
    const result = await tryGeneratePreview(description);
    if (!root.isConnected) return;
    backBusy = false;
    if (result.ok) {
      backPreviewUrl = result.url;
    } else {
      backError.textContent = result.error;
    }
    renderBackSection();
  }

  backPrompt.addEventListener("input", () => {
    backError.textContent = "";
    renderBackSection();
  });
  btnGenerate.addEventListener("click", () => void runGeneration());
  btnRegen.addEventListener("click", () => void runGeneration());
  btnDiscard.addEventListener("click", () => {
    backPreviewUrl = null;
    backError.textContent = "";
    renderBackSection();
  });
  btnUse.addEventListener("click", () => {
    if (!backPreviewUrl || backBusy) return;
    const url = backPreviewUrl;
    backBusy = true;
    renderBackSection();
    void saveCustomBackImage(url)
      .then(() => setActiveBack("custom"))
      .then(() => {
        if (!root.isConnected) return;
        backBusy = false;
        backSaved = url;
        backActive = "custom";
        backPreviewUrl = null;
        backPrompt.value = "";
        refreshBackThumb();
        renderBackSection();
      })
      .catch((err: unknown) => {
        if (!root.isConnected) return;
        backBusy = false;
        console.warn("[brass-booth] couldn't save card back:", err);
        backError.textContent = "Couldn't save that card back — try again.";
        renderBackSection();
      });
  });
  btnDeck.addEventListener("click", () => {
    if (backBusy) return;
    backBusy = true;
    renderBackSection();
    void setActiveBack("deck")
      .then(() => {
        if (!root.isConnected) return;
        backBusy = false;
        backActive = "deck";
        refreshBackThumb();
        renderBackSection();
      })
      .catch((err: unknown) => {
        if (!root.isConnected) return;
        backBusy = false;
        console.warn("[brass-booth] couldn't switch card backs:", err);
        backError.textContent = "Couldn't switch backs — try again.";
        renderBackSection();
      });
  });
  btnCustom.addEventListener("click", () => {
    if (backBusy || !backSaved) return;
    backBusy = true;
    renderBackSection();
    void setActiveBack("custom")
      .then(() => {
        if (!root.isConnected) return;
        backBusy = false;
        backActive = "custom";
        refreshBackThumb();
        renderBackSection();
      })
      .catch((err: unknown) => {
        if (!root.isConnected) return;
        backBusy = false;
        console.warn("[brass-booth] couldn't switch card backs:", err);
        backError.textContent = "Couldn't switch backs — try again.";
        renderBackSection();
      });
  });
  btnDelete.addEventListener("click", () => {
    if (backBusy) return;
    backBusy = true;
    renderBackSection();
    void deleteCustomBackImage()
      .then(() => {
        if (!root.isConnected) return;
        backBusy = false;
        backSaved = null;
        backActive = "deck";
        refreshBackThumb();
        renderBackSection();
      })
      .catch((err: unknown) => {
        if (!root.isConnected) return;
        backBusy = false;
        console.warn("[brass-booth] couldn't delete card back:", err);
        backError.textContent = "Couldn't delete that back — try again.";
        renderBackSection();
      });
  });

  void Promise.all([getActiveBack(), getCustomBackImage()]).then(
    ([active, saved]) => {
      if (!root.isConnected) return;
      backActive = active;
      backSaved = saved;
      refreshBackThumb();
      renderBackSection();
    },
  );
  renderBackSection();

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
 * custom card back), saved TTS voice clips, the device
 * reading-history id, daily tarot & rune draws, and all remaining
 * localStorage preferences.
 */
export async function resetBoothData(): Promise<void> {
  await clearAllLocalData();
  await clearTtsCache();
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
