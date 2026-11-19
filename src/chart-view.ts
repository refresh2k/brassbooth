/** Chart screen: computed wheel (local) + cloud-written interpretations. */
import {
  assertCloudAllowed,
  cloudGenerate,
  cloudGeneratePro,
  friendlyCloudError,
} from "./cloud";

import {
  computeChart,
  SIGNS,
  type BirthMoment,
  type NatalChart,
  type PlanetId,
  type PlanetPosition,
} from "./ephemeris";
import { isFirebaseConfigured } from "./firebase";
import {
  listReadings,
  saveReading,
  type Reading,
  type ReadingType,
} from "./readings";
import { getBirthData, getPrefs, getSummary, type BirthData } from "./store";
import { voiceFor } from "./voice";
import { renderWheel } from "./wheel";

function formatDegree(degreeInSign: number, signIndex: number): string {
  const deg = Math.floor(degreeInSign);
  const min = Math.floor((degreeInSign - deg) * 60);
  return `${deg}°${String(min).padStart(2, "0")}' ${SIGNS[signIndex].name}`;
}

function planetById(chart: NatalChart, id: PlanetId): PlanetPosition {
  return chart.bodies.find((b) => b.planet.id === id)!;
}

function profileLine(summary: string | null): string {
  return summary ? `Seeker's approved profile:\n${summary}\n\n` : "";
}

export function buildPlanetInput(
  chart: NatalChart,
  pos: PlanetPosition,
  summary: string | null,
  voice: string,
): string {
  const hits = chart.aspects.filter(
    (h) => h.a.id === pos.planet.id || h.b.id === pos.planet.id,
  );
  const aspects =
    hits.length > 0
      ? hits
          .map(
            (h) =>
              `${h.aspect.name} ${(h.a.id === pos.planet.id ? h.b : h.a).name} (orb ${h.orb.toFixed(1)}°)`,
          )
          .join("; ")
      : "none within orb";
  return (
    voice +
    `Interpret natal ${pos.planet.name} at ` +
    `${formatDegree(pos.degreeInSign, pos.signIndex)} in Whole Sign house ` +
    `${pos.house}. Natal aspects: ${aspects}.\n\n${profileLine(summary)}` +
    "2-3 sentences, second person, no headers, no AI disclaimers.\n"
  );
}

export function buildHouseInput(
  house: number,
  signIndex: number,
  occupants: PlanetPosition[],
  summary: string | null,
  voice: string,
): string {
  const holding =
    occupants.length > 0
      ? `holding ${occupants.map((o) => o.planet.name).join(", ")}`
      : "holding no planets";
  return (
    voice +
    `Interpret natal Whole Sign house ${house} in ${SIGNS[signIndex].name}, ` +
    `${holding}.\n\n${profileLine(summary)}` +
    "2-3 sentences, second person, no headers, no AI disclaimers.\n"
  );
}

export function buildFullInput(chart: NatalChart, summary: string | null, voice: string): string {
  const lines = chart.bodies.map(
    (b) =>
      `- ${b.planet.name}: ${formatDegree(b.degreeInSign, b.signIndex)}, house ${b.house}`,
  );
  const aspects = chart.aspects.map(
    (a) =>
      `- ${a.a.name} ${a.aspect.name.toLowerCase()} ${a.b.name} (orb ${a.orb.toFixed(1)}°)`,
  );
  return (
    voice +
    "Write a natal chart reading, 500-700 words, with short sections: " +
    "Core drives, Emotional nature, Relationships, Work & craft, Current " +
    "chapter. Second person, no AI disclaimers.\n\n" +
    `Positions (Whole Sign houses):\n${lines.join("\n")}\n` +
    `Ascendant ${formatDegree(chart.ascendant % 30, Math.floor(chart.ascendant / 30))}, ` +
    `MC ${formatDegree(chart.mc % 30, Math.floor(chart.mc / 30))}, ` +
    `Moon ${chart.moonPhaseName}.\n` +
    `Aspects:\n${aspects.join("\n")}\n\n${profileLine(summary)}`
  );
}

export function mountChartView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Computed on this device · Whole Sign houses</p>
    <h1>Natal Chart</h1>
    <p class="lede">Positions, Ascendant, aspects, and moon phase are
    calculated locally with astronomy math. Interpretations are written
    by the cloud from computed positions — birth data stays local.</p>
  </header>

  <div id="chart-gate"></div>

  <section class="panel hidden" id="chart-result" aria-labelledby="h-wheel">
    <h2 id="h-wheel">Your wheel</h2>
    <p id="chart-meta" class="ephemeris-readout"></p>
    <div id="wheel-wrap"></div>
    <h3>Placements</h3>
    <ul id="placements" class="placements"></ul>
    <p class="hint">Tap a planet or house number to highlight its aspects.</p>
  </section>

  <section class="panel hidden" id="chart-detail" aria-labelledby="h-detail">
    <h2 id="h-detail">Details</h2>
    <div id="detail-body"></div>
  </section>

  <section class="panel hidden" id="chart-full" aria-labelledby="h-full">
    <h2 id="h-full">Full reading <span id="full-badge"></span></h2>
    <p class="model-note" id="full-model"></p>
    <div class="reading" id="full-text"></div>
    <div class="row">
      <button type="button" class="gold" id="btn-full">Write full chart reading</button>
    </div>
    <p class="form-error" id="full-error" role="alert"></p>
  </section>
  `;

  const gate = root.querySelector("#chart-gate")!;
  const result = root.querySelector("#chart-result")!;
  const meta = root.querySelector("#chart-meta")!;
  const wheelWrap = root.querySelector("#wheel-wrap")!;
  const detail = root.querySelector("#chart-detail")!;
  const detailBody = root.querySelector("#detail-body")!;
  const placements = root.querySelector("#placements")!;

  let chart: NatalChart | null = null;
  let selected: PlanetId | null = "sun";
  let selectedHouse: number | null = null;
  let interpToken = 0;
  let interpBusy = false;
  let fullBusy = false;
  const fullPanel = root.querySelector("#chart-full")!;
  const fullBadge = root.querySelector("#full-badge")!;
  const fullModel = root.querySelector("#full-model")!;
  const fullText = root.querySelector("#full-text")!;
  const btnFull = root.querySelector<HTMLButtonElement>("#btn-full")!;
  const fullError = root.querySelector("#full-error")!;

  function redraw(): void {
    if (!chart) return;
    renderWheel(
      wheelWrap as HTMLElement,
      chart,
      selected,
      selectedHouse,
      onSelect,
      onHouse,
    );
    markPlacements();
    renderDetail();
  }

  // Plain-word labels under the wheel: every placement readable
  // without knowing a single glyph. Tapping one selects it; the
  // angles jump to the houses they cusp (ASC → 1, MC → 10).
  function placementRow(
    name: string,
    pos: string,
    onPick: () => void,
    mark: { id?: string; house?: number },
    glyph?: string,
  ): void {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    if (mark.id !== undefined) btn.dataset.id = mark.id;
    if (mark.house !== undefined) btn.dataset.house = String(mark.house);
    btn.innerHTML = `<span class="pl-name"></span><span class="pl-pos"></span>`;
    btn.querySelector(".pl-name")!.textContent =
      glyph !== undefined ? `${glyph} ${name}` : name;
    btn.querySelector(".pl-pos")!.textContent = pos;
    btn.addEventListener("click", onPick);
    li.append(btn);
    placements.append(li);
  }

  function buildPlacements(sel: NatalChart): void {
    placements.replaceChildren();
    for (const b of sel.bodies) {
      placementRow(
        b.planet.name,
        `${formatDegree(b.degreeInSign, b.signIndex)} · House ${b.house}`,
        () => onSelect(b.planet.id),
        { id: b.planet.id },
        b.planet.glyph,
      );
    }
    placementRow(
      "Ascendant",
      formatDegree(sel.ascendant % 30, Math.floor(sel.ascendant / 30)),
      () => onHouse(1),
      { house: 1 },
    );
    placementRow(
      "MC",
      formatDegree(sel.mc % 30, Math.floor(sel.mc / 30)),
      () => onHouse(10),
      { house: 10 },
    );
    markPlacements();
  }

  function markPlacements(): void {
    placements
      .querySelectorAll<HTMLButtonElement>("button")
      .forEach((btn) => {
        const planetSel =
          btn.dataset.id !== undefined &&
          btn.dataset.id === selected &&
          selectedHouse === null;
        const houseSel =
          btn.dataset.house !== undefined &&
          Number(btn.dataset.house) === selectedHouse;
        btn.classList.toggle("sel", planetSel || houseSel);
      });
  }

  function houseSignIndex(house: number): number {
    return (chart!.ascSignIndex + house - 1) % 12;
  }

  function interpKey(): { type: ReadingType; key: string; title: string } {
    if (selectedHouse !== null) {
      return {
        type: "chart-house",
        key: `house-${selectedHouse}`,
        title: `House ${selectedHouse}`,
      };
    }
    const pos = planetById(chart!, selected ?? "sun");
    return {
      type: "chart-planet",
      key: pos.planet.id,
      title: pos.planet.name,
    };
  }

  function renderDetail(): void {
    if (!chart) return;
    const current = chart;
    const token = ++interpToken;

    let head: string;
    let middle: string;
    if (selectedHouse !== null) {
      const sign = houseSignIndex(selectedHouse);
      const occupants = current.bodies.filter(
        (b) => b.house === selectedHouse,
      );
      head = `
      <div class="detail-head">
        <span class="detail-glyph">${SIGNS[sign].glyph}</span>
        <div>
          <div class="Detail-name">House ${selectedHouse}</div>
          <div class="Detail-pos">${SIGNS[sign].name} · ${
            occupants.length > 0
              ? occupants.map((o) => o.planet.name).join(", ")
              : "No planets"
          }</div>
        </div>
      </div>`;
      middle =
        occupants.length > 0
          ? `<h3>Occupants</h3><ul class="aspects">${occupants
              .map(
                (o) =>
                  `<li>${o.planet.glyph} ${o.planet.name} — ${formatDegree(o.degreeInSign, o.signIndex)}</li>`,
              )
              .join("")}</ul>`
          : "";
    } else {
      const pos = planetById(current, selected ?? "sun");
      const hits = current.aspects.filter(
        (h) => h.a.id === pos.planet.id || h.b.id === pos.planet.id,
      );
      const others = hits
        .map((h) => {
          const other = h.a.id === pos.planet.id ? h.b : h.a;
          return `<li>${h.aspect.glyph} ${h.aspect.name} ${other.glyph} ${other.name} <span class="orb">(orb ${h.orb.toFixed(1)}°)</span></li>`;
        })
        .join("");
      head = `
      <div class="detail-head">
        <span class="detail-glyph">${pos.planet.glyph}</span>
        <div>
          <div class="Detail-name">${pos.planet.name}</div>
          <div class="Detail-pos">${formatDegree(pos.degreeInSign, pos.signIndex)} · House ${pos.house}</div>
        </div>
      </div>`;
      middle = `
      <h3>Aspects</h3>
      ${others ? `<ul class="aspects">${others}</ul>` : "<p>None within orb.</p>"}
      <h3>Moon</h3>
      <p>☽ ${current.moonPhaseName} · ${(current.moonIllumination * 100).toFixed(0)}% lit</p>`;
    }

    detailBody.innerHTML =
      head +
      middle +
      `
      <h3>Interpretation <span id="interp-badge"></span></h3>
      <p class="model-note" id="interp-model"></p>
      <div class="reading" id="interp-text"></div>
      <div class="row" id="interp-row"></div>
      <p class="form-error" id="interp-error" role="alert"></p>
    `;
    const badge = detailBody.querySelector("#interp-badge")!;
    const modelNote = detailBody.querySelector("#interp-model")!;
    const interpText = detailBody.querySelector("#interp-text")!;
    const interpRow = detailBody.querySelector("#interp-row")!;
    const interpError = detailBody.querySelector("#interp-error")!;

    function showSaved(r: Reading | null): void {
      if (token !== interpToken) return;
      if (!r) {
        interpText.textContent = "";
        return;
      }
      badge.innerHTML = `<span class="badge badge--in-cloud sm">IN_CLOUD</span>`;
      modelNote.textContent = r.model;
      interpText.textContent = r.text;
    }

    function showCloudLink(): void {
      if (token !== interpToken) return;
      interpRow.innerHTML =
        `<a class="ghost-link" href="#/settings">Turn on cloud mode for readings</a>`;
    }

    if (isFirebaseConfigured()) {
      const { type, key } = interpKey();
      async function decideInterp(found: Reading | null): Promise<void> {
        showSaved(found);
        // No cached reading: cloud on → generate; cloud off → link.
        if (found || token !== interpToken) return;
        const prefs = await getPrefs();
        if (token !== interpToken || !root.isConnected) return;
        if (prefs.localOnly) showCloudLink();
        else void runInterp(current);
      }
      void listReadings(type, 50)
        .then((items) => decideInterp(items.find((r) => r.meta.key === key) ?? null))
        .catch(() => decideInterp(null));
    }

    async function runInterp(sel: NatalChart): Promise<void> {
      if (interpBusy) return;
      interpBusy = true;
      interpError.textContent = "";
      interpText.textContent = "Interpreting…";
      try {
        await assertCloudAllowed();
          const [summary, birth, prefs] = await Promise.all([
            getSummary(),
            getBirthData(),
            getPrefs(),
          ]);
          const profile =
            summary?.status === "approved" ? summary.text : null;
          const voice = voiceFor(prefs.roast);
          const { type, key, title } = interpKey();
          const input =
            type === "chart-house"
              ? buildHouseInput(
                  selectedHouse!,
                  houseSignIndex(selectedHouse!),
                  sel.bodies.filter((b) => b.house === selectedHouse),
                  profile,
                  voice,
                )
              : buildPlanetInput(
                  sel,
                  planetById(sel, selected ?? "sun"),
                  profile,
                  voice,
                );
          const reading = await cloudGenerate(input, {
            birth,
            screen: profile ?? "",
          });
          const saved: Reading = {
            id: "",
            type,
            title: `${title} interpretation`,
            text: reading.text,
            model: reading.model,
            inferenceSource: reading.inferenceSource,
            meta: { key },
            createdAtMillis: Date.now(),
          };
          saved.id = await saveReading(saved);
          showSaved(saved);
        } catch (err) {
          interpText.textContent = "";
          interpError.textContent =
            friendlyCloudError(err);
      } finally {
        interpBusy = false;
      }
    }
  }

  function onSelect(id: PlanetId): void {
    selected = id;
    selectedHouse = null;
    redraw();
  }

  function onHouse(house: number): void {
    selectedHouse = house;
    selected = null;
    redraw();
  }

  function showFull(r: Reading, fellBack: boolean): void {
    fullBadge.innerHTML = `<span class="badge badge--in-cloud sm">IN_CLOUD</span>`;
    fullModel.textContent =
      r.model + (fellBack ? " (Pro needs Blaze billing — Flash wrote this)" : "");
    fullText.textContent = r.text;
  }

  async function runFull(sel: NatalChart): Promise<void> {
    if (fullBusy) return;
    fullBusy = true;
    fullError.textContent = "";
    fullText.textContent = "Writing your chart reading…";
    try {
      await assertCloudAllowed();
      const [summary, birth, prefs] = await Promise.all([
        getSummary(),
        getBirthData(),
        getPrefs(),
      ]);
      const profile =
        summary?.status === "approved" ? summary.text : null;
      const input = buildFullInput(
        sel,
        profile,
        voiceFor(prefs.roast),
      );
      const reading = await cloudGeneratePro(input, {
        birth,
        screen: profile ?? "",
      });
      const saved: Reading = {
        id: "",
        type: "chart-full",
        title: "Full chart reading",
        text: reading.text,
        model: reading.model,
        inferenceSource: reading.inferenceSource,
        meta: {},
        createdAtMillis: Date.now(),
      };
      saved.id = await saveReading(saved);
      showFull(saved, reading.fellBack);
    } catch (err) {
      fullText.textContent = "";
      fullError.textContent =
        friendlyCloudError(err);
    } finally {
      fullBusy = false;
    }
  }

  function loadFullReading(sel: NatalChart): void {
    if (!isFirebaseConfigured()) return;
    async function decideFull(items: Reading[]): Promise<void> {
      const prefs = await getPrefs();
      if (!root.isConnected) return;
      if (items.length > 0) {
        showFull(items[0], false);
      }
      if (prefs.localOnly) {
        btnFull.outerHTML =
          `<a class="ghost-link" href="#/settings">Turn on cloud mode for readings</a>`;
        return;
      }
      btnFull.parentElement!.classList.add("hidden");
      if (items.length === 0) void runFull(sel);
    }
    void listReadings("chart-full", 5)
      .then((items) => decideFull(items))
      .catch(() => decideFull([]));
  }

  function cast(moment: BirthMoment, data: BirthData): void {
    const computed = computeChart(moment);
    chart = computed;
    meta.textContent =
      `${data.placeLabel} · ${data.dateISO} ${data.timeHHMM} ` +
      `(UTC${data.offsetHours >= 0 ? "+" : ""}${data.offsetHours})`;
    result.classList.remove("hidden");
    detail.classList.remove("hidden");
    fullPanel.classList.remove("hidden");
    fullText.textContent = "";
    fullBadge.innerHTML = "";
    fullModel.textContent = "";
    buildPlacements(computed);
    redraw();
    loadFullReading(computed);
  }

  // Birth data is fixed by onboarding — cast straight from the saved
  // record. Without one (partial interview), point back at it.
  void getBirthData().then((saved) => {
    if (!root.isConnected) return;
    if (!saved) {
      gate.innerHTML =
        `<section class="panel"><p>Finish the <a href="#/interview">interview</a> ` +
        `first — your wheel casts from the birth data saved there.</p></section>`;
      return;
    }
    cast(
      {
        utc: new Date(saved.utcISO),
        latitude: saved.latitude,
        longitude: saved.longitude,
      },
      saved,
    );
  });
}
