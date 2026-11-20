/**
 * Rune pouch page: a leather pouch drawn in inline SVG (grimoire
 * styling, no new assets). Click the pouch → shuffle animation →
 * one Elder Futhark rune plus one crystal from the shared
 * crystals dataset. The day's draw is stored and the daily
 * reading references it.
 */
import { remedyById } from "./data/crystals-herbs";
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
  host.append(glyph, name, meaning, use, note);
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
      <svg viewBox="0 0 120 140" aria-hidden="true">
        <ellipse cx="60" cy="128" rx="34" ry="7" class="pouch-shadow"/>
        <path class="pouch-body" d="M30 52 C26 78 30 104 44 120 C54 128 66 128 76 120 C90 104 94 78 90 52 Z"/>
        <path class="pouch-fold" d="M30 52 C40 44 50 58 60 50 C70 42 80 58 90 52 L86 44 C76 38 68 50 60 44 C52 38 44 50 34 44 Z"/>
        <path class="pouch-cord" d="M38 58 C48 66 72 66 82 58" fill="none"/>
        <circle class="pouch-bead" cx="60" cy="64" r="5"/>
        <text class="pouch-rune" x="60" y="102" text-anchor="middle">ᚱ</text>
      </svg>
      <span class="pouch-hint">Tap to shake &amp; draw</span>
    </button>
    <div id="rune-result" class="rune-result" aria-live="polite"></div>
  </section>
  `;

  const pouch = root.querySelector<HTMLButtonElement>("#pouch")!;
  const result = root.querySelector<HTMLElement>("#rune-result")!;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let busy = false;

  const existing = getDayDraw(todayISO());
  if (existing) renderDraw(result, existing);

  pouch.addEventListener("click", () => {
    if (busy) return;
    busy = true;
    const cast = (): void => {
      const draw = drawDay(todayISO());
      saveDayDraw(draw);
      renderDraw(result, draw);
      pouch.classList.remove("shuffling");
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
