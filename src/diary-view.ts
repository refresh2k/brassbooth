/**
 * Step 3 diary: one entry per day (free text + mood tag), stored
 * locally only. Nano reads entries on-device when building the
 * profile summary; raw text never enters any cloud payload.
 */
import {
  recommendRemedy,
  suggestionLine,
} from "./data/crystals-herbs";
import {
  getDiaryEntries,
  getDiaryEntry,
  saveDiaryEntry,
} from "./store";

export const MOODS = [
  "Happy",
  "Calm",
  "Content",
  "Excited",
  "Grateful",
  "Hopeful",
  "Tired",
  "Stressed",
  "Anxious",
  "Sad",
  "Lonely",
  "Irritable",
  "Bored",
  "Angry",
];

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const SAVED_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-11-26" → "26 November 2026", parsed directly (no timezone). Pure. */
function formatSavedDate(dateISO: string): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  return `${d} ${SAVED_MONTHS[m - 1]} ${y}`;
}

export function mountDiaryView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Daily diary · local only</p>
    <h1>Diary</h1>
    <p class="lede">Your diary never leaves your device.</p>
  </header>

  <figure class="diary-book">
    <video src="/booth/book-loop.mp4" poster="/booth/book-loop.jpg" autoplay muted loop playsinline preload="auto" aria-hidden="true"></video>
  </figure>

  <section class="panel" aria-labelledby="h-compose">
    <h2 id="h-compose">Today's entry</h2>
    <form id="diary-form" class="form-grid">
      <label class="span">Entry date
        <input id="d-date" type="date" required />
      </label>
      <label class="span">Mood
        <input id="d-mood" type="text" maxlength="60" autocomplete="off"
          placeholder="How does today feel?" list="d-mood-list" />
        <datalist id="d-mood-list"></datalist>
      </label>
      <label class="span">Your entry
        <textarea id="d-text" rows="5" placeholder="A few honest lines…"></textarea>
      </label>
      <p class="booth-pick span" id="diary-pick" aria-live="polite"></p>
      <div class="row span">
        <button type="submit" class="gold">Save entry</button>
        <span class="hint" id="diary-saved"></span>
      </div>
    </form>
  </section>

  <section class="panel" aria-labelledby="h-past">
    <h2 id="h-past">Past entries</h2>
    <ul id="diary-list" class="diary-list"></ul>
    <p class="history-more hidden" id="diary-more"><a class="ghost-link" href="#/calendar">See all past entries in the calendar</a></p>
  </section>
  `;

  const form = root.querySelector<HTMLFormElement>("#diary-form")!;
  const dateInput = root.querySelector<HTMLInputElement>("#d-date")!;
  const moodInput = root.querySelector<HTMLInputElement>("#d-mood")!;
  const moodList = root.querySelector<HTMLDataListElement>("#d-mood-list")!;
  for (const m of MOODS) {
    const option = document.createElement("option");
    option.value = m;
    moodList.append(option);
  }
  const textInput = root.querySelector<HTMLTextAreaElement>("#d-text")!;
  const savedNote = root.querySelector("#diary-saved")!;
  const list = root.querySelector("#diary-list")!;
  const more = root.querySelector("#diary-more")!;
  const pick = root.querySelector("#diary-pick")!;

  dateInput.value = todayISO();

  // Diary tie-in: the shared helper reads mood + words on-device
  // and surfaces a suggestion. Raw text never leaves the device.
  function updatePick(): void {
    const words = textInput.value.trim();
    if (!words) {
      pick.textContent = "";
      return;
    }
    const remedy = recommendRemedy(`${moodInput.value} ${words}`);
    pick.textContent = `For this entry: ${suggestionLine(remedy)}`;
  }

  async function loadIntoComposer(dateISO: string): Promise<void> {
    const entry = await getDiaryEntry(dateISO);
    dateInput.value = dateISO;
    moodInput.value = entry?.mood ?? "";
    textInput.value = entry?.text ?? "";
    savedNote.textContent = "";
    updatePick();
  }

  async function refreshList(): Promise<void> {
    // One past the cap, just to know the calendar link is due.
    const entries = await getDiaryEntries(4);
    list.replaceChildren();
    more.classList.add("hidden");
    if (entries.length === 0) {
      const li = document.createElement("li");
      li.className = "diary-empty";
      li.textContent = "No entries yet — today is a good day to start.";
      list.append(li);
      return;
    }
    // The plate shows only the last three — the calendar holds them all.
    for (const e of entries.slice(0, 3)) {
      const li = document.createElement("li");
      li.className = "diary-item";
      const head = document.createElement("button");
      head.type = "button";
      head.className = "diary-head";
      const excerpt =
        e.text.length > 90 ? `${e.text.slice(0, 90)}…` : e.text;
      head.textContent =
        e.mood.trim() === ""
          ? `${e.dateISO} — ${excerpt}`
          : `${e.dateISO} · ${e.mood} — ${excerpt}`;
      const body = document.createElement("div");
      body.className = "diary-body";
      body.hidden = true;
      const full = document.createElement("p");
      full.textContent = e.text;
      const entryPick = document.createElement("p");
      entryPick.className = "booth-pick";
      entryPick.textContent = `For this entry: ${suggestionLine(recommendRemedy(`${e.mood} ${e.text}`))}`;
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "ghost";
      edit.textContent = "Edit this entry";
      edit.addEventListener("click", () => void loadIntoComposer(e.dateISO));
      body.append(full, entryPick, edit);
      head.addEventListener("click", () => {
        body.hidden = !body.hidden;
      });
      li.append(head, body);
      list.append(li);
    }
    if (entries.length > 3) more.classList.remove("hidden");
  }

  dateInput.addEventListener("change", () => {
    if (dateInput.value) void loadIntoComposer(dateInput.value);
  });
  textInput.addEventListener("input", updatePick);
  moodInput.addEventListener("input", updatePick);

  // The placeholder clears on focus (click included) and comes back
  // on blur only when the field is empty.
  const moodPlaceholder = moodInput.placeholder;
  moodInput.addEventListener("focus", () => {
    moodInput.placeholder = "";
  });
  moodInput.addEventListener("blur", () => {
    if (moodInput.value === "") moodInput.placeholder = moodPlaceholder;
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const dateISO = dateInput.value || todayISO();
    const text = textInput.value.trim();
    if (!text) {
      savedNote.textContent = "Write a line or two first.";
      return;
    }
    void saveDiaryEntry({
      dateISO,
      text,
      mood: moodInput.value.trim(),
      updatedAt: Date.now(),
    }).then(() => {
      savedNote.textContent = `Saved · ${formatSavedDate(dateISO)}`;
      void refreshList();
    });
  });

  void loadIntoComposer(todayISO()).then(() => refreshList());
}
