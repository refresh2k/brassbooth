/**
 * Step 5 timing calendar: computed transits per day (moon, good-day
 * flags, suggestions) plus reading and diary history on their dates.
 */
import {
  daySky,
  daySuggestion,
  goodDayReason,
  monthGrid,
  moonGlyph,
  type DaySky,
} from "./calendar";
import { cleanGeneratedText } from "./clean-text";
import { isModelBackendConfigured } from "./model-backend";
import { runeForDate } from "./data/runes";
import { listRecentReadings, type Reading } from "./readings";
import { getDiaryEntries, type DiaryEntry } from "./store";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function localISO(millis: number): string {
  const d = new Date(millis);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function todayLocalISO(): string {
  return localISO(Date.now());
}

export function mountCalendarView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim cal-masthead">
    <p class="eyebrow">Timing</p>
    <h1>Calendar</h1>
    <p class="lede">Moon phases and good days, month by month.
    Tap a date to see its moon, rune, readings, and diary entry.</p>
  </header>

  <section class="panel" aria-label="Month">
    <div class="cal-nav">
      <button type="button" class="ghost" id="cal-prev">← Prev</button>
      <h2 id="cal-title"></h2>
      <button type="button" class="ghost" id="cal-next">Next →</button>
    </div>
    <div class="cal-grid" id="cal-grid" role="grid" aria-label="Days"></div>
  </section>

  <section class="panel hidden" id="cal-detail" aria-label="Day detail">
    <h2 id="cal-date"></h2>
    <div id="cal-body"></div>
  </section>
  `;

  const title = root.querySelector("#cal-title")!;
  const grid = root.querySelector("#cal-grid")!;
  const detail = root.querySelector("#cal-detail")!;
  const dateTitle = root.querySelector("#cal-date")!;
  const body = root.querySelector("#cal-body")!;

  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth() + 1;
  let skies = new Map<string, DaySky>();
  let readingsByDate = new Map<string, Reading[]>();
  let diaryByDate = new Map<string, DiaryEntry>();
  let firebaseOn = false;
  let selectedISO: string | null = null;

  function computeMonth(): void {
    skies = new Map();
    for (const week of monthGrid(year, month)) {
      for (const iso of week) {
        if (iso) skies.set(iso, daySky(iso));
      }
    }
  }

  function renderGrid(): void {
    title.textContent = `${MONTHS[month - 1]} ${year}`;
    grid.replaceChildren();
    for (const dow of ["S", "M", "T", "W", "T", "F", "S"]) {
      const h = document.createElement("div");
      h.className = "cal-dow";
      h.textContent = dow;
      grid.append(h);
    }
    const today = todayLocalISO();
    for (const week of monthGrid(year, month)) {
      for (const iso of week) {
        const cell = document.createElement("button");
        cell.type = "button";
        if (!iso) {
          cell.className = "cal-day pad";
          cell.disabled = true;
          grid.append(cell);
          continue;
        }
        const sky = skies.get(iso)!;
        const good = goodDayReason(sky.transit);
        cell.className =
          "cal-day" +
          (iso === today ? " today" : "") +
          (good ? " good" : "");
        if (good) cell.title = good;
        const num = document.createElement("span");
        num.className = "cal-num";
        num.textContent = String(Number(iso.slice(8)));
        const moon = document.createElement("span");
        moon.className = "cal-moon";
        moon.textContent = moonGlyph(sky.transit.moonPhaseAngle);
        cell.append(num, moon);
        const dots = document.createElement("span");
        dots.className = "cal-dots";
        if ((readingsByDate.get(iso) ?? []).length > 0) {
          const d = document.createElement("span");
          d.className = "mark readings";
          d.title = "Reading saved";
          d.textContent = "✦";
          dots.append(d);
        }
        if (diaryByDate.has(iso)) {
          const d = document.createElement("span");
          d.className = "mark diary";
          d.title = "Diary entry";
          d.textContent = "◆";
          dots.append(d);
        }
        cell.append(dots);
        cell.addEventListener("click", () => showDay(iso));
        grid.append(cell);
      }
    }
  }

  function showDay(iso: string, opts: { scroll?: boolean } = {}): void {
    const sky = skies.get(iso);
    if (!sky) return;
    selectedISO = iso;
    detail.classList.remove("hidden");
    const d = new Date(`${iso}T12:00:00Z`);
    dateTitle.textContent = d.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    });
    const t = sky.transit;
    const tight = t.aspects.slice(0, 3);
    const readings = readingsByDate.get(iso) ?? [];
    const diary = diaryByDate.get(iso);
    const rune = runeForDate(iso);
    body.innerHTML = `
      <p>☽ ${t.moonPhaseName} · ${(t.moonIllumination * 100).toFixed(0)}% illuminated</p>
      <p class="suggestion"></p>
      <h3>Rune of the day</h3>
      <div class="day-rune">
        <span class="rune-glyph sm" aria-hidden="true"></span>
        <span class="rune-name sm"></span>
        <span class="rune-meaning sm"></span>
      </div>
      <h3>In the sky</h3>
      <ul class="aspects">
        ${tight.map((a) => `<li>${a.a.name} ${a.aspect.name.toLowerCase()} ${a.b.name}</li>`).join("")}
      </ul>
      <h3>Readings</h3>
      <div class="day-readings"></div>
      <h3>Diary</h3>
      <div class="day-diary"></div>
    `;
    body.querySelector(".suggestion")!.textContent = daySuggestion(sky);
    body.querySelector(".day-rune .rune-glyph")!.textContent = rune.glyph;
    body.querySelector(".day-rune .rune-name")!.textContent = rune.name;
    body.querySelector(".day-rune .rune-meaning")!.textContent =
      `— ${rune.meaning}`;
    const rWrap = body.querySelector(".day-readings")!;
    if (readings.length === 0) {
      rWrap.innerHTML = "<p>No readings saved on this day.</p>";
    } else {
      for (const r of readings) {
        const item = document.createElement("div");
        item.className = "history-item";
        const head = document.createElement("button");
        head.type = "button";
        head.className = "diary-head";
        head.textContent = r.title;
        const full = document.createElement("p");
        full.hidden = true;
        full.textContent = cleanGeneratedText(r.text);
        head.addEventListener("click", () => {
          full.hidden = !full.hidden;
        });
        item.append(head, full);
        rWrap.append(item);
      }
    }
    const dWrap = body.querySelector(".day-diary")!;
    if (!diary) {
      dWrap.innerHTML = `<p>No diary entry — <a href="#/diary">write one</a>.</p>`;
    } else {
      const p = document.createElement("p");
      p.textContent =
        diary.mood.trim() === ""
          ? diary.text
          : `${diary.mood} — ${diary.text}`;
      dWrap.append(p);
    }
    if (opts.scroll !== false) detail.scrollIntoView({ block: "nearest" });
  }

  function shiftMonth(delta: number): void {
    month += delta;
    if (month < 1) {
      month = 12;
      year--;
    } else if (month > 12) {
      month = 1;
      year++;
    }
    selectedISO = null;
    detail.classList.add("hidden");
    computeMonth();
    renderGrid();
  }

  root.querySelector("#cal-prev")!.addEventListener("click", () => shiftMonth(-1));
  root.querySelector("#cal-next")!.addEventListener("click", () => shiftMonth(1));

  computeMonth();
  renderGrid();
  // Today by default: the right column shows its detail immediately
  // instead of the empty "choose a day" plate.
  showDay(todayLocalISO(), { scroll: false });

  void getDiaryEntries(400).then((entries) => {
    diaryByDate = new Map(entries.map((e) => [e.dateISO, e]));
    renderGrid();
    if (selectedISO) showDay(selectedISO, { scroll: false });
  });

  firebaseOn = isModelBackendConfigured();
  if (firebaseOn) {
    void listRecentReadings(200)
      .then((items) => {
        readingsByDate = new Map();
        for (const r of items) {
          const iso = localISO(r.createdAtMillis);
          const list = readingsByDate.get(iso) ?? [];
          list.push(r);
          readingsByDate.set(iso, list);
        }
        renderGrid();
        if (selectedISO) showDay(selectedISO, { scroll: false });
      })
      .catch(() => {
        // History unavailable — transits still render.
      });
  }
}
