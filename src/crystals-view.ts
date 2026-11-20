/**
 * Crystals & Herbs tab: a searchable reference for how to use
 * crystals and herbs. Free-text situation search ("sensitive
 * phone call") plus browse by crystal/herb. All picks go through
 * the shared recommendRemedy() helper.
 */
import {
  REMEDIES,
  recommendRemedy,
  suggestionLine,
  type Remedy,
  type RemedyKind,
} from "./data/crystals-herbs";

type KindFilter = "all" | RemedyKind;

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

function remedyCard(r: Remedy): HTMLLIElement {
  const li = document.createElement("li");
  li.className = `remedy-card remedy--${r.kind}`;
  const title = document.createElement("h3");
  title.textContent = r.name;
  const badge = document.createElement("span");
  badge.className = `remedy-kind remedy-kind--${r.kind}`;
  badge.textContent = r.kind;
  title.append(" ", badge);
  const forLine = document.createElement("p");
  forLine.className = "remedy-for";
  forLine.textContent = `For: ${r.situations.join(" · ")}`;
  const howLine = document.createElement("p");
  howLine.className = "remedy-how";
  howLine.textContent = `${r.howTo} (${r.uses.join(", ")})`;
  li.append(title, forLine, howLine);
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
  li.append(ritual);
  if (r.teaNote) {
    const tea = document.createElement("p");
    tea.className = "remedy-tea";
    tea.textContent = `Tea: ${r.teaNote}`;
    li.append(tea);
  }
  return li;
}

export function mountCrystalsView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Stones &amp; leaves · the Booth's cabinet</p>
    <h1>Crystals &amp; Herbs</h1>
    <p class="lede">Describe the situation — a sensitive phone call, a
    restless night — and the Booth points at a stone or a leaf. Or
    browse the whole cabinet below.</p>
  </header>

  <section class="panel" aria-label="Search">
    <form id="ch-form" class="form-grid">
      <label class="span">Situation
        <input id="ch-search" type="search" autocomplete="off"
          placeholder="e.g. sensitive phone call" />
      </label>
      <div class="row span ch-kinds" role="group" aria-label="Browse">
        <button type="button" class="pill current" data-kind="all">All</button>
        <button type="button" class="pill" data-kind="crystal">Crystals</button>
        <button type="button" class="pill" data-kind="herb">Herbs</button>
      </div>
    </form>
    <p class="booth-pick" id="ch-pick" aria-live="polite"></p>
  </section>

  <section class="panel" aria-label="Cabinet">
    <h2 id="ch-count">Cabinet</h2>
    <ul id="ch-list" class="remedy-grid"></ul>
  </section>
  `;

  const search = root.querySelector<HTMLInputElement>("#ch-search")!;
  const pick = root.querySelector("#ch-pick")!;
  const count = root.querySelector("#ch-count")!;
  const list = root.querySelector("#ch-list")!;
  let kind: KindFilter = "all";

  function render(): void {
    const q = search.value;
    const shown = REMEDIES.filter(
      (r) => (kind === "all" || r.kind === kind) && matches(r, q),
    );
    if (q.trim() !== "") {
      const top = recommendRemedy(q);
      pick.textContent = `The Booth suggests: ${suggestionLine(top)}`;
    } else {
      pick.textContent = "";
    }
    count.textContent =
      shown.length === REMEDIES.length
        ? `Cabinet · ${shown.length}`
        : `Cabinet · ${shown.length} of ${REMEDIES.length}`;
    list.replaceChildren();
    if (shown.length === 0) {
      const li = document.createElement("li");
      li.className = "remedy-empty";
      li.textContent = "Nothing in the cabinet matches — try fewer words.";
      list.append(li);
      return;
    }
    for (const r of shown) list.append(remedyCard(r));
  }

  root.querySelectorAll<HTMLButtonElement>("[data-kind]").forEach((btn) => {
    btn.addEventListener("click", () => {
      kind = btn.dataset.kind as KindFilter;
      root
        .querySelectorAll("[data-kind]")
        .forEach((b) => b.classList.toggle("current", b === btn));
      render();
    });
  });
  search.addEventListener("input", render);
  root.querySelector("#ch-form")!.addEventListener("submit", (e) => e.preventDefault());
  render();
}
