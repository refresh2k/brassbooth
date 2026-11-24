/**
 * Rune pouch page: the cut-out leather-pouch photo (/rune-pouch.png).
 * Click the pouch → shake animation → the pouch is replaced by one
 * Elder Futhark rune plus one crystal from the shared crystals
 * dataset. The day's draw is stored and the daily reading
 * references it.
 */
import { remedyById } from "./data/crystals-herbs";
import { remedyImg } from "./remedy-art";
import {
  drawDay,
  getDayDraw,
  runeById,
  saveDayDraw,
  type DayDraw,
} from "./data/runes";

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function renderDraw(host: HTMLElement, draw: DayDraw): void {
  const rune = runeById(draw.runeId);
  const crystal = remedyById(draw.crystalId);
  host.replaceChildren();
  if (!rune || !crystal) return;
  const glyph = document.createElement("p");
  glyph.className = "rune-glyph";
  glyph.textContent = rune.glyph;
  const name = document.createElement("h3");
  name.className = "rune-name";
  name.textContent = `${rune.name} · ${crystal.name}`;
  const meaning = document.createElement("p");
  meaning.className = "rune-meaning";
  meaning.textContent = rune.meaning;
  const use = document.createElement("p");
  use.className = "rune-crystal-use";
  use.textContent = `Carry ${crystal.name}: ${crystal.howTo}`;
  const note = document.createElement("p");
  note.className = "hint";
  note.textContent = "Cast for today — your daily reading will speak of this draw.";
  // Companion crystal portrait; a missing file self-removes and the
  // result reads exactly as before (see remedy-art.ts). Glyph untouched.
  const crystalImg = remedyImg(
    crystal.id,
    `${crystal.name} specimen`,
    "rune-crystal-img",
  );
  host.append(glyph, name, crystalImg, meaning, use, note);
}

export function mountRunesView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Cast the bones · one draw a day</p>
    <h1>Rune Pouch</h1>
    <p class="lede">Shake the pouch and draw: one rune of the Elder
    Futhark and one companion crystal for the day.</p>
  </header>

  <section class="panel rune-panel" aria-label="Pouch">
    <button type="button" class="rune-pouch" id="pouch" aria-label="Shake the pouch and draw">
      <img class="pouch-photo" src="/rune-pouch.png" alt="Brown leather rune pouch" />
      <span class="pouch-hint">Tap to shake &amp; draw</span>
    </button>
    <div id="rune-result" class="rune-result" aria-live="polite"></div>
  </section>
  `;

  const pouch = root.querySelector<HTMLButtonElement>("#pouch")!;
  const result = root.querySelector<HTMLElement>("#rune-result")!;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let busy = false;

  // One rune a day: once today's draw is stored, the pouch is gone
  // and the draw — rune, crystal, and reading — stands alone in
  // its place. No disabled pouch, no resting line; the result
  // standing alone IS the state.
  function revealDraw(draw: DayDraw): void {
    pouch.remove();
    renderDraw(result, draw);
  }

  // Revisit with today's pick already stored: no draw, so no
  // shake — the result is simply standing in the pouch's place.
  const existing = getDayDraw(todayISO());
  if (existing) {
    revealDraw(existing);
  }

  pouch.addEventListener("click", () => {
    if (busy) return;
    // The stored draw is the guard, re-read per tap: a previous
    // day's pick never blocks today, and a tap after today's
    // pick (or from another tab's save) refuses a second draw —
    // the stored draw takes the pouch's place instead.
    const stored = getDayDraw(todayISO());
    if (stored) {
      revealDraw(stored);
      return;
    }
    busy = true;
    const cast = (): void => {
      const draw = drawDay(todayISO());
      saveDayDraw(draw);
      revealDraw(draw);
      busy = false;
    };
    if (reducedMotion) {
      cast();
      return;
    }
    pouch.classList.add("shuffling");
    window.setTimeout(cast, 700);
  });
}
