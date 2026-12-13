/**
 * First-run wheel stage: the birth-moment picker as a full-screen
 * hero. Web gets the Stargate dial, phones get a touch wheel
 * picker (the dial module picks). Confirming computes the age
 * locally: under 18
 * leaves for disney.com, 18+ persists the moment and moves on.
 */
import { getPrefs, saveBirthMoment, savePrefs } from "./store";
import { mountStargateDial } from "./stargate";
import { mountVoiceToggle } from "./voice-toggle";
import { calcAgeYears } from "./time";

export const MINOR_REDIRECT = "https://www.disney.com/";

export function mountWheelStage(
  root: HTMLElement,
  onConfirm: () => void,
): void {
  root.innerHTML = `
  <div class="stage wheel-stage">
    <header class="masthead hero">
      <p class="eyebrow">The Brass Booth</p>
      <h1>When were you born?</h1>
      <p class="lede">Enter your date and time of birth. This booth is
      for adults only — your birthday stays on this device.</p>
    </header>
    <section class="panel booth-features" aria-labelledby="h-features">
      <h2 id="h-features">What the Booth offers</h2>
      <ul>
        <li><strong>Tarot</strong> - a daily three-card draw and reading.</li>
        <li><strong>Today</strong> - your daily horoscope.</li>
        <li><strong>Chart</strong> - your full birth chart.</li>
        <li><strong>Runes</strong> - one rune draw a day from the pouch.</li>
        <li><strong>Ouija</strong> - ask a question: the board, the crystal ball, or the Brassmaster answers.</li>
        <li><strong>Palm</strong> - a palm reading.</li>
        <li><strong>Cabinet</strong> - crystals and remedies matched to your readings.</li>
        <li><strong>Diary and Calendar</strong> - a private diary and a timing calendar.</li>
      </ul>
      <p>Readings are written by the Booth's own model, reached through
      this site. Your birth data stays on this device, and there is no
      account to make.</p>
    </section>
    <div id="wheel-dial"></div>
    <p class="form-error" id="wheel-error" role="alert"></p>
    <div class="wheel-prefs">
      <div id="wheel-voice"></div>
      <label class="toggle">
        <input type="checkbox" id="wheel-local" />
        <span>Keep everything on this device</span>
      </label>
      <p class="toggle-note" id="wheel-local-note"></p>
    </div>
    <div class="row center">
      <button type="button" class="gold big" id="wheel-confirm">Confirm my birthday</button>
    </div>
    <div class="row center">
      <a class="ghost-link" href="#/setup">How readings work</a>
    </div>
  </div>
  `;

  // No preset: the dial starts empty and the visitor sets every field.
  const dial = mountStargateDial(
    root.querySelector("#wheel-dial")!,
    null,
    undefined,
    { orbit: true },
  );

  // Booth prefs up front: roast voice from the very first question,
  // and the local-only switch before anything can generate.
  mountVoiceToggle(root.querySelector("#wheel-voice")!);
  const wheelLocal = root.querySelector<HTMLInputElement>("#wheel-local")!;
  const wheelLocalNote = root.querySelector("#wheel-local-note")!;
  function updateWheelLocalNote(): void {
    wheelLocalNote.textContent = wheelLocal.checked
      ? "On: readings are only made when they can stay on this device."
      : "Off: readings are written by the Booth's model through this site.";
  }
  wheelLocal.addEventListener("change", () => {
    updateWheelLocalNote();
    void getPrefs().then((prefs) =>
      savePrefs({ ...prefs, localOnly: wheelLocal.checked }),
    );
  });
  void getPrefs().then((prefs) => {
    wheelLocal.checked = prefs.localOnly;
    updateWheelLocalNote();
  });

  root.querySelector("#wheel-confirm")!.addEventListener("click", () => {
    const v = dial.getValue();
    if (!v) {
      root.querySelector("#wheel-error")!.textContent =
        "Set your birth date and time first - turn the rings (or tap the middle to type it) so every field is filled in.";
      return;
    }
    const pad = (n: number): string => String(n).padStart(2, "0");
    const dateISO = `${v.year}-${pad(v.month)}-${pad(v.day)}`;
    const timeHHMM = `${pad(v.hour)}:${pad(v.minute)}`;
    if (calcAgeYears(dateISO) < 18) {
      window.location.href = MINOR_REDIRECT;
      return;
    }
    void saveBirthMoment({
      dateISO,
      timeHHMM,
      confirmedAt: Date.now(),
    }).then(onConfirm);
  });
}
