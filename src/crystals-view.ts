/**
 * Crystals & Herbs tab: a searchable reference for how to use
 * crystals and herbs. Free-text situation search ("sensitive
 * phone call") renders the Booth's suggestion as remedy cards,
 * and one dropdown holds the whole cabinet — picking a remedy
 * shows its card underneath. All picks go through the shared
 * recommendRemedy() helper.
 */
import {
  REMEDIES,
  recommendRemedy,
  remedyById,
  type Remedy,
} from "./data/crystals-herbs";
import { remedyImg } from "./remedy-art";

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
  howLine.textContent = `${r.howTo} (${r.uses.join(", ")})`;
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

export function mountCrystalsView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Stones &amp; leaves · the Booth's cabinet</p>
    <h1>Crystals &amp; Herbs</h1>
    <p class="lede">Describe the situation — a sensitive phone call, a
    restless night — and the Booth points at a stone or a leaf. Or
    pick one remedy from the cabinet below.</p>
  </header>

  <section class="panel" aria-label="Search">
    <form id="ch-form" class="form-grid">
      <label class="span">Situation
        <input id="ch-search" type="search" autocomplete="off"
          placeholder="e.g. sensitive phone call" />
      </label>
    </form>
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
  // The dropdown holds the whole cabinet; the card underneath shows
  // the chosen remedy. Nothing is chosen until the visitor picks.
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
    count.textContent =
      shown.length === REMEDIES.length
        ? `Cabinet · ${shown.length}`
        : `Cabinet · ${shown.length} of ${REMEDIES.length}`;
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
  select.addEventListener("change", () => {
    selectedId = select.value === "" ? null : select.value;
    render();
  });
  root.querySelector("#ch-form")!.addEventListener("submit", (e) => e.preventDefault());
  render();
}
