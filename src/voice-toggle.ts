/**
 * Fortune voice toggle (Normal default / Roast opt-in). Lives in
 * Settings only; the mode persists per device and rides in the
 * prompt for local and cloud calls. Switching affects the next
 * reading only.
 */
import { getPrefs, savePrefs } from "./store";

function paintGroup(group: Element, roast: boolean): void {
  group
    .querySelectorAll<HTMLButtonElement>("[data-voice]")
    .forEach((b) => {
      const on = (b.dataset.voice === "roast") === roast;
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });
}

let synced = false;

export function mountVoiceToggle(container: HTMLElement): void {
  container.innerHTML = `
    <div class="voice-toggle" role="radiogroup" aria-label="Fortune voice">
      <span class="voice-label">Voice</span>
      <button type="button" data-voice="normal" role="radio">Normal</button>
      <button type="button" data-voice="roast" role="radio">Roast</button>
    </div>`;
  const group = container.querySelector(".voice-toggle")!;
  void getPrefs().then((prefs) => paintGroup(group, prefs.roast));
  group
    .querySelectorAll<HTMLButtonElement>("[data-voice]")
    .forEach((b) => {
      b.addEventListener("click", () => {
        const roast = b.dataset.voice === "roast";
        void getPrefs()
          .then((prefs) => savePrefs({ ...prefs, roast }))
          .then(() => {
            window.dispatchEvent(new CustomEvent("brass-voice"));
          });
      });
    });
  if (!synced) {
    synced = true;
    window.addEventListener("brass-voice", () => {
      void getPrefs().then((prefs) => {
        document
          .querySelectorAll(".voice-toggle")
          .forEach((g) => paintGroup(g, prefs.roast));
      });
    });
  }
}
