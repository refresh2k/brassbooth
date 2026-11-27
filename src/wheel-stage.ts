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
      <p class="eyebrow">Step right up · The Brass Booth</p>
      <h1>When were you born?</h1>
      <p class="lede">Enter your date and time of birth to step
      inside. This booth is for adults only — your birthday stays on
      this device.</p>
      <p class="hint">If you're under 18, you'll leave the booth.</p>
    </header>
    <div id="wheel-dial"></div>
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
      <a class="ghost-link" href="#/setup">Set up local AI first</a>
    </div>
  </div>
  `;

  const dial = mountStargateDial(
    root.querySelector("#wheel-dial")!,
    { year: 1990, month: 6, day: 15, hour: 12, minute: 0 },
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
      ? "On: the interview stays private on this device."
      : "Off: the interview uses this device when possible, otherwise runs securely online.";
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
