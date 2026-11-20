/**
 * Settings screen: device status, cloud mode, fortune voice, the
 * local-data export, and booth reset. Cloud mode off is Strict mode:
 * everything stays on this device and cloud calls are refused.
 */
import { isFirebaseConfigured } from "./firebase";
import { checkNanoAvailability } from "./nano";
import { mountVoiceToggle } from "./voice-toggle";
import {
  clearBirthData,
  clearBirthMoment,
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
import { getDeck } from "./decks";
import { applyTheme, getTheme, setTheme, THEMES, type ThemeId } from "./theme";

export function mountSettingsView(
  root: HTMLElement,
  opts: { onReset?: () => void } = {},
): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Your booth · your rules</p>
    <h1>Settings</h1>
    <p class="lede">Device status, cloud mode, the Brassmaster's voice,
    and everything stored on this device.</p>
    <div class="badges">
      <span id="badge-nano" class="badge badge--checking">Checking…</span>
      <span id="badge-firebase" class="badge badge--checking">Firebase…</span>
    </div>
  </header>

  <section class="panel" aria-labelledby="h-device">
    <h2 id="h-device">On-device check</h2>
    <p>Gemini Nano availability on this browser
    (<code class="inline">LanguageModel</code> / <code class="inline">window.ai</code>).
    When Nano is missing the app routes to cloud inference and the intake
    flow continues unchanged.</p>
    <pre class="output" id="nano-output">Checking…</pre>
  </section>

  <section class="panel" aria-labelledby="h-cloud">
    <h2 id="h-cloud">Cloud mode</h2>
    <p>On: readings generate in the cloud. Off: everything stays on
    this device and cloud calls are refused. Needs Gemini Nano on
    this device for on-device features.</p>
    <label class="toggle">
      <input type="checkbox" id="cloud-mode" />
      <span>Cloud mode</span>
    </label>
    <p class="toggle-note" id="cloud-note"></p>
  </section>

  <section class="panel" aria-labelledby="h-voice">
    <h2 id="h-voice">Fortune voice</h2>
    <p>Normal is warm and playful. Roast is funny and mildly
    offensive — opt-in only. Applies to the next reading.</p>
    <div id="voice-mount"></div>
  </section>

  <section class="panel" aria-labelledby="h-style">
    <h2 id="h-style">Booth style</h2>
    <p>Three whole-page styles, same layout. Brassworks is the
    grimoire booth; Witchy is deep forest green and gold; Classic is
    parchment, deep reds, and classic gold.</p>
    <div class="deck-row theme-row" id="theme-row"></div>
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
    <strong>Privacy rule.</strong> Birth data, raw interview answers, and diary
    entries never leave the device. Only a user-approved summary goes to the cloud.
  </aside>

  <section class="panel" aria-labelledby="h-reset">
    <h2 id="h-reset">Reset booth</h2>
    <p>Clears the stored birth moment, interview answers, and approved
    summary, and returns to the wheel. Diary entries and reading
    history are kept.</p>
    <div class="row">
      <button id="btn-reset" type="button" class="ghost">Reset booth</button>
    </div>
  </section>

  <footer>The Brass Booth · natal chart live · Apache-2.0</footer>
  `;

  const firebaseBadge = root.querySelector("#badge-firebase")!;

  if (isFirebaseConfigured()) {
    firebaseBadge.className = "badge badge--linked";
    firebaseBadge.textContent = "Firebase · Linked";
  } else {
    firebaseBadge.className = "badge badge--checking";
    firebaseBadge.textContent = "Firebase · Awaiting project";
  }

  const nanoBadge = root.querySelector("#badge-nano")!;
  const nanoOutput = root.querySelector("#nano-output")!;

  function renderNanoReport(report: Awaited<ReturnType<typeof checkNanoAvailability>>): void {
    if (report.status === "available") {
      nanoBadge.className = "badge badge--on-device";
      nanoBadge.textContent = "ON_DEVICE";
      nanoOutput.textContent = `ON_DEVICE — ${report.detail}`;
    } else {
      nanoBadge.className = "badge badge--in-cloud-fallback";
      nanoBadge.textContent = "IN_CLOUD (FALLBACK)";
      nanoOutput.textContent = `IN_CLOUD (FALLBACK) — ${report.detail}`;
    }
  }

  void checkNanoAvailability().then(renderNanoReport);

  mountVoiceToggle(root.querySelector("#voice-mount")!);

  // Booth style picker: same persisted pattern as the deck picker.
  // The style applies live; no re-mount, no state lost.
  let theme: ThemeId = getTheme();
  function renderThemePicker(): void {
    const themeRow = root.querySelector("#theme-row")!;
    themeRow.replaceChildren();
    for (const t of THEMES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "deck-card" + (theme === t.id ? " current" : "");
      btn.setAttribute("aria-pressed", theme === t.id ? "true" : "false");
      btn.innerHTML = `<span class="deck-name"></span><span class="deck-blurb"></span>`;
      btn.querySelector(".deck-name")!.textContent = t.name;
      btn.querySelector(".deck-blurb")!.textContent = t.blurb;
      btn.addEventListener("click", () => {
        if (theme === t.id) return;
        theme = t.id;
        setTheme(theme);
        applyTheme(theme);
        renderThemePicker();
      });
      themeRow.append(btn);
    }
  }
  renderThemePicker();

  // Cloud mode is Strict inverted: checked means localOnly is false.
  const cloudToggle = root.querySelector<HTMLInputElement>("#cloud-mode")!;
  const cloudNote = root.querySelector("#cloud-note")!;
  function updateCloudNote(): void {
    cloudNote.textContent = cloudToggle.checked
      ? "On: readings generate in the cloud."
      : "Off: everything stays on this device — readings will ask you to turn this on.";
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

  function row(label: string, value: string): void {
    const li = document.createElement("li");
    li.textContent = `${label}: ${value}`;
    exportList.append(li);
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
      let deviceId: string | null = null;
      try {
        deviceId = localStorage.getItem("local-sky-device");
      } catch {
        // ignore
      }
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
        deviceId,
      };
      exportText = JSON.stringify(doc, null, 2);
      const answers = turns.filter((t) => t.role === "answer").length;
      row("Birth moment", moment ? `${moment.dateISO} ${moment.timeHHMM}` : "none yet");
      row("Birth data", birth ? birth.placeLabel : "none yet");
      row("Interview turns", `${turns.length} (${answers} answers)`);
      row(
        "Summary",
        summary ? `${summary.status} · ${summary.text.slice(0, 60)}…` : "none yet",
      );
      row("Diary entries", String(diary.length));
      row(
        "Preferences",
        `cloud ${prefs.localOnly ? "off" : "on"} · voice ${prefs.roast ? "roast" : "normal"}`,
      );
      row("Deck", getDeck());
      row("Style", getTheme());
      exportPreview.textContent = exportText;
    } catch (err) {
      exportError.textContent = `Could not read local data: ${String(err)}`;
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
      exportError.textContent = `Export failed: ${String(err)}`;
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
    void Promise.all([clearBirthMoment(), clearBirthData(), clearTurns(), clearSummary()]).then(
      () => {
        if (opts.onReset) opts.onReset();
      },
    );
  });
}
