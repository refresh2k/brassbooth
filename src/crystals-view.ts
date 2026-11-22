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
import { remedyImg } from "./remedy-art";

const GROUPS: { kind: RemedyKind; label: string }[] = [
  { kind: "crystal", label: "Crystals" },
  { kind: "herb", label: "Herbs" },
];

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
  // Specimen portrait first; a missing file self-removes and the
  // detail reads exactly as before (see remedy-art.ts).
  detail.append(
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
    </form>
    <p class="booth-pick" id="ch-pick" aria-live="polite"></p>
  </section>

  <section class="panel" aria-label="Cabinet">
    <h2 id="ch-count">Cabinet</h2>
    <div id="ch-groups"></div>
    <p class="remedy-empty" id="ch-empty" hidden>Nothing in the cabinet matches — try fewer words.</p>
  </section>
  `;

  const search = root.querySelector<HTMLInputElement>("#ch-search")!;
  const pick = root.querySelector("#ch-pick")!;
  const count = root.querySelector("#ch-count")!;
  const groupsEl = root.querySelector("#ch-groups")!;
  const emptyEl = root.querySelector<HTMLElement>("#ch-empty")!;
  // Both groups start open with every remedy collapsed to a name row.
  const groupOpen: Record<RemedyKind, boolean> = { crystal: true, herb: true };
  // One expanded remedy per group at most, so the page stays short.
  const expanded: Record<RemedyKind, string | null> = { crystal: null, herb: null };

  function render(): void {
    const q = search.value;
    const searching = q.trim() !== "";
    const shown = REMEDIES.filter((r) => matches(r, q));
    if (searching) {
      const top = recommendRemedy(q);
      pick.textContent = `The Booth suggests: ${suggestionLine(top)}`;
    } else {
      pick.textContent = "";
    }
    count.textContent =
      shown.length === REMEDIES.length
        ? `Cabinet · ${shown.length}`
        : `Cabinet · ${shown.length} of ${REMEDIES.length}`;
    emptyEl.hidden = shown.length !== 0;
    groupsEl.replaceChildren();
    for (const g of GROUPS) {
      const names = shown.filter((r) => r.kind === g.kind);
      // While searching, groups with matches open themselves and
      // groups with none stay closed; otherwise the toggles rule.
      const open = searching ? names.length > 0 : groupOpen[g.kind];
      const group = document.createElement("div");
      group.className = "ch-group";
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "ch-group-toggle";
      toggle.setAttribute("aria-expanded", String(open));
      const label = document.createElement("span");
      label.textContent = g.label;
      const n = document.createElement("span");
      n.className = "ch-group-count";
      n.textContent = String(names.length);
      toggle.append(label, n);
      toggle.addEventListener("click", () => {
        groupOpen[g.kind] = !groupOpen[g.kind];
        render();
      });
      group.append(toggle);
      if (open) {
        const ul = document.createElement("ul");
        ul.className = "ch-names";
        for (const r of names) {
          const li = document.createElement("li");
          li.className = "ch-item";
          const isOpen = expanded[g.kind] === r.id;
          const nameBtn = document.createElement("button");
          nameBtn.type = "button";
          nameBtn.className = "ch-name";
          nameBtn.setAttribute("aria-expanded", String(isOpen));
          nameBtn.textContent = r.name;
          nameBtn.addEventListener("click", () => {
            expanded[g.kind] = isOpen ? null : r.id;
            render();
          });
          li.append(nameBtn);
          if (isOpen) {
            const holder = document.createElement("div");
            holder.className = "ch-detail";
            holder.append(remedyDetail(r));
            li.append(holder);
          }
          ul.append(li);
        }
        group.append(ul);
      }
      groupsEl.append(group);
    }
  }

  search.addEventListener("input", render);
  root.querySelector("#ch-form")!.addEventListener("submit", (e) => e.preventDefault());
  render();
}
