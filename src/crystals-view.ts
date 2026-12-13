/**
 * Cabinet tab: a searchable reference for how to use
 * crystals and herbs. Free-text situation search ("sensitive
 * phone call") renders the Booth's suggestion as remedy cards,
 * and one dropdown holds the whole cabinet — picking a remedy
 * shows its card underneath. All picks go through the shared
 * recommendRemedy() helper.
 */
import {
  buildCabinetSituationInput,
  fallbackCabinetSituation,
  hasCabinetHistory,
  sanitizeCabinetSituation,
  type CabinetHistory,
} from "./cabinet-situation";
import {
  REMEDIES,
  recommendRemedy,
  remedyById,
  type Remedy,
} from "./data/crystals-herbs";
import { isModelBackendConfigured } from "./model-backend";
import { askNanoStrict } from "./nano-chat";
import { listRecentReadings } from "./readings";
import { remedyImg } from "./remedy-art";
import { getDiaryEntries, getSummary } from "./store";

function matches(r: Remedy, query: string): boolean {
  const q = query.toLowerCase().trim();
  if (q === "") return true;
  const hay = [
    r.name,
    r.kind,
    ...r.situations,
    ...r.keywords,
    ...r.uses,
    r.howTo,
    ...r.ritual.steps,
    r.ritual.breathing,
    r.ritual.mindfulness,
  ]
    .join(" ")
    .toLowerCase();
  return q.split(/\s+/).every((tok) => hay.includes(tok));
}

function remedyDetail(r: Remedy): HTMLDivElement {
  const detail = document.createElement("div");
  detail.className = `remedy-card remedy--${r.kind}`;
  const head = document.createElement("h3");
  head.textContent = r.name;
  const kind = document.createElement("span");
  kind.className = "remedy-kind";
  kind.textContent = r.kind;
  head.append(" ", kind);
  const forLine = document.createElement("p");
  forLine.className = "remedy-for";
  forLine.textContent = `For: ${r.situations.join(" · ")}`;
  const howLine = document.createElement("p");
  howLine.className = "remedy-how";
  howLine.textContent = r.howTo;
  const usesLine = document.createElement("p");
  usesLine.className = "remedy-uses";
  usesLine.textContent = `Uses: ${r.uses.join(", ")}`;
  const ritual = document.createElement("div");
  ritual.className = "remedy-ritual";
  const ritualHead = document.createElement("h4");
  ritualHead.textContent = "Ritual";
  const steps = document.createElement("ol");
  for (const s of r.ritual.steps) {
    const step = document.createElement("li");
    step.textContent = s;
    steps.append(step);
  }
  const breath = document.createElement("p");
  breath.className = "ritual-breath";
  const breathLead = document.createElement("strong");
  breathLead.textContent = "Breathing: ";
  breath.append(breathLead, r.ritual.breathing);
  const mind = document.createElement("p");
  mind.className = "ritual-mind";
  const mindLead = document.createElement("strong");
  mindLead.textContent = "Mindfulness: ";
  mind.append(mindLead, r.ritual.mindfulness);
  ritual.append(ritualHead, steps, breath, mind);
  // Specimen portrait after the name; a missing file self-removes
  // and the card reads exactly as before (see remedy-art.ts).
  detail.append(
    head,
    remedyImg(r.id, `${r.name} specimen`, "remedy-img"),
    forLine,
    howLine,
    usesLine,
    ritual,
  );
  if (r.teaNote) {
    const tea = document.createElement("p");
    tea.className = "remedy-tea";
    tea.textContent = `Tea: ${r.teaNote}`;
    detail.append(tea);
  }
  return detail;
}

/**
 * The Booth's suggestion for a search: the top recommendation
 * plus further strong matches from the search filter, capped at
 * three cards. A suggestion can mix crystals and herbs. Pure.
 */
export function suggestionCards(query: string): Remedy[] {
  const top = recommendRemedy(query);
  const rest = REMEDIES.filter(
    (r) => r.id !== top.id && matches(r, query),
  );
  return [top, ...rest].slice(0, 3);
}

/** Breathing room between the sticky bar and the landed dropdown. */
const CABINET_SCROLL_MARGIN = 8;

/**
 * Land the dropdown just below the sticky brass bar, so the card
 * that loaded underneath it is in view. Same offset approach as
 * the shared engage-scroll: the bar's live bottom edge plus a
 * margin, smooth unless the visitor prefers reduced motion.
 * Down-only — never yanks a dropdown already at the top.
 */
function scrollSelectToTop(select: HTMLSelectElement): void {
  const nav = document.querySelector(".topnav");
  const navBottom =
    nav === null ? 0 : Math.max(0, nav.getBoundingClientRect().bottom);
  const delta = Math.round(
    select.getBoundingClientRect().top - navBottom - CABINET_SCROLL_MARGIN,
  );
  if (delta <= 0) return;
  const reduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  window.scrollBy({ top: delta, behavior: reduced ? "auto" : "smooth" });
}

export function mountCrystalsView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Stones &amp; leaves · the Booth's cabinet</p>
    <h1>Cabinet</h1>
    <p class="lede">Describe the situation, like a sensitive phone call or a restless night, and the Booth will pick a crystal or herb for you. Pick one yourself from the cabinet below.</p>
  </header>

  <section class="panel" aria-label="Search">
    <form id="ch-form" class="form-grid">
      <label class="span">Situation
        <input id="ch-search" type="search" autocomplete="off"
          placeholder="e.g. sensitive phone call" />
      </label>
    </form>
    <div class="row">
      <button type="button" class="ghost" id="ch-from-history">Set from my recent readings</button>
    </div>
    <p class="hint" id="ch-ai-note" aria-live="polite"></p>
    <div id="ch-pick" aria-live="polite"></div>
  </section>

  <section class="panel" aria-label="Cabinet">
    <h2 id="ch-count">Cabinet</h2>
    <div class="form-grid">
      <label class="span">Choose a crystal or herb
        <select id="ch-select" aria-label="Choose a crystal or herb"></select>
      </label>
    </div>
    <div id="ch-card"></div>
    <p class="remedy-empty" id="ch-empty" hidden>Nothing in the cabinet matches — try fewer words.</p>
  </section>
  `;

  const search = root.querySelector<HTMLInputElement>("#ch-search")!;
  const pick = root.querySelector("#ch-pick")!;
  const count = root.querySelector("#ch-count")!;
  const select = root.querySelector<HTMLSelectElement>("#ch-select")!;
  const card = root.querySelector("#ch-card")!;
  const emptyEl = root.querySelector<HTMLElement>("#ch-empty")!;
  const fromHistory =
    root.querySelector<HTMLButtonElement>("#ch-from-history")!;
  const aiNote = root.querySelector("#ch-ai-note")!;
  // The situation box opens on the default ("low energy", with its
  // suggestions below) while the picker opens blank — no card until
  // the visitor picks one. Clicking into the untouched default
  // blanks the box so the visitor can type their own.
  const DEFAULT_SITUATION = "low energy";
  search.value = DEFAULT_SITUATION;
  // The current auto-filled situation (the default, or what the
  // local AI set from previous logged data). Blank once the visitor
  // types or focuses — their own words are never cleared, and an
  // auto-fill never clobbers them.
  let autoSituation = DEFAULT_SITUATION;
  let inferring = false;
  // The dropdown holds the whole cabinet; the card underneath shows
  // the chosen remedy once one is picked. Blank (the default) means
  // nothing chosen, and re-picking it clears the card.
  let selectedId: string | null = null;

  function render(): void {
    const q = search.value;
    const searching = q.trim() !== "";
    const shown = REMEDIES.filter((r) => matches(r, q));
    // Suggestions are cards — the card itself is the display, so
    // tapping one needs no further action. Empty without a search.
    pick.replaceChildren();
    if (searching) {
      const label = document.createElement("p");
      label.className = "ch-suggest-label";
      label.textContent = "The Booth suggests:";
      pick.append(label);
      for (const r of suggestionCards(q)) {
        pick.append(remedyDetail(r));
      }
    }
    count.textContent = "Cabinet";
    emptyEl.hidden = shown.length !== 0;
    // The dropdown always holds the whole cabinet — blank plus
    // all 20 remedies — whether or not a situation is typed. The
    // search narrows only the suggestion cards and the count, never
    // the select's options, so a choice is never filtered out.
    select.replaceChildren();
    // First option stays blank: the prompt text lives in the label
    // above the select now (too wide for the box on mobile).
    // Blank selected means nothing chosen — no card underneath.
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = "";
    select.append(blank);
    for (const r of REMEDIES) {
      const opt = document.createElement("option");
      opt.value = r.id;
      opt.textContent = r.name;
      select.append(opt);
    }
    select.value = selectedId ?? "";
    // Choosing another remedy swaps the card underneath.
    card.replaceChildren();
    const current = selectedId === null ? null : remedyById(selectedId);
    if (current !== null) card.append(remedyDetail(current));
  }

  search.addEventListener("input", render);
  // Typed words break the auto-fill: the box is the visitor's now.
  search.addEventListener("input", () => {
    if (search.value !== autoSituation) autoSituation = "";
  });
  // First click into the untouched default (or an untouched AI-set
  // situation): blank the box (and the suggestions with it). The
  // visitor's own words are never cleared.
  search.addEventListener("focus", () => {
    if (
      search.value === DEFAULT_SITUATION ||
      (autoSituation !== "" && search.value === autoSituation)
    ) {
      search.value = "";
      autoSituation = "";
      render();
    }
  });
  select.addEventListener("change", (e) => {
    selectedId = select.value === "" ? null : select.value;
    render();
    // Blank selected means nothing chosen — no card underneath,
    // so no scroll. (The shared engage-scroll still sees this
    // change as page use, exactly as before.)
    if (selectedId === null) return;
    // This interaction already has a resting place — the dropdown
    // at the top, card in view below it — so the root-level
    // engage-scroll must not fire on this same change. One scroll,
    // no fighting: the dropdown-at-top position always wins.
    e.stopPropagation();
    scrollSelectToTop(select);
  });
  root.querySelector("#ch-form")!.addEventListener("submit", (e) => e.preventDefault());

  /** Previous logged data for the situation guess; each source degrades alone. */
  async function collectCabinetHistory(): Promise<CabinetHistory> {
    const [summary, diary, readings] = await Promise.all([
      getSummary().catch(() => null),
      getDiaryEntries(5).catch(() => []),
      isModelBackendConfigured()
        ? listRecentReadings(5).catch(() => [])
        : Promise.resolve([]),
    ]);
    return {
      readings: readings.map((r) => ({ title: r.title, text: r.text })),
      diary: diary
        .filter((d) => d.text.trim() !== "")
        .map((d) => ({ mood: d.mood, text: d.text })),
      summaryText:
        summary && summary.text.trim() !== "" ? summary.text : null,
    };
  }

  /**
   * Set the situation box from previous logged data: the on-device
   * model names it (strict — diary text never leaves the device), or
   * the shared keyword helper reads the same history when Nano is
   * missing. Auto mode only fills an untouched box; the button
   * always applies.
   */
  async function inferSituation(auto: boolean): Promise<void> {
    if (inferring) return;
    if (
      auto &&
      (autoSituation === "" || search.value !== autoSituation)
    ) {
      return;
    }
    inferring = true;
    fromHistory.disabled = true;
    aiNote.textContent = "Reading your recent entries…";
    try {
      const history = await collectCabinetHistory();
      if (!search.isConnected) return;
      if (!hasCabinetHistory(history)) {
        aiNote.textContent =
          "No recent readings or diary entries yet — showing the default.";
        return;
      }
      let situation = "";
      let onDevice = false;
      if (isModelBackendConfigured()) {
        try {
          const reply = await askNanoStrict(
            buildCabinetSituationInput(history),
          );
          situation = sanitizeCabinetSituation(reply.text);
          onDevice = situation !== "";
        } catch {
          // No on-device model (or a bad reply): fall through to
          // the keyword helper, which reads the same history
          // locally. Nothing here ever goes to the cloud.
        }
      }
      if (situation === "") situation = fallbackCabinetSituation(history);
      if (situation === "") {
        aiNote.textContent =
          "Couldn't read your recent entries — showing the default.";
        return;
      }
      // The visitor may have typed while the guess was landing.
      if (auto && search.value !== autoSituation) return;
      search.value = situation;
      autoSituation = situation;
      render();
      aiNote.textContent = onDevice
        ? "Situation set from your recent readings · on-device"
        : "Situation set from your recent readings";
    } finally {
      inferring = false;
      fromHistory.disabled = false;
      if (aiNote.textContent === "Reading your recent entries…") {
        aiNote.textContent = "";
      }
    }
  }

  fromHistory.addEventListener("click", () => void inferSituation(false));
  render();
  // Auto-fill on open; the guards inside leave a typed box alone.
  void inferSituation(true);
}
