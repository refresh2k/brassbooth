/** Chart screen: computed wheel (local) + cloud-written interpretations. */
import {
  assertCloudAllowed,
  cloudGenerate,
  cloudGeneratePro,
  friendlyCloudError,
} from "./cloud";
import { cleanGeneratedText } from "./clean-text";

import {
  computeChart,
  SIGNS,
  type BirthMoment,
  type NatalChart,
  type PlanetId,
  type PlanetPosition,
} from "./ephemeris";
import { isModelBackendConfigured } from "./model-backend";
import {
  listReadings,
  saveReading,
  type Reading,
  type ReadingType,
} from "./readings";
import { getBirthData, getPrefs, getSummary, type BirthData } from "./store";
import { voiceFor } from "./voice";
import { showWaitingVeil } from "./waiting-veil";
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

/**
 * Chart-page-only instruction, appended after the shared Brassmaster
 * voice in every chart builder below (planet, house, full). The Chart
 * page opens with the reading's substance — no carnival-barker
 * framing anywhere in the generated text. Warm and plain-spoken
 * stays; the midway act goes. Today, Tarot, and Oracle prompts never
 * see this string.
 */
export const CHART_NO_BARKER =
  "Chart-reading rule: open directly with the reading itself — the " +
  "chart, the placements, what they mean for the seeker. No " +
  "carnival-barker framing anywhere in the reading: no midway " +
  'patter, no "step right up", no "welcome, my friend". Stay ' +
  "warm and plain-spoken throughout. ";

/**
 * Chart-page-only grounding, appended with CHART_NO_BARKER in every
 * chart builder below. The positions and Whole Sign houses in the
 * prompt are already computed for the displayed chart — the model
 * uses them verbatim and never recomputes houses of its own. Today,
 * Tarot, and Oracle prompts never see this string.
 */
export const CHART_GROUNDING =
  "Grounding rule: the positions and Whole Sign houses below are " +
  "already computed for this chart — use them exactly as given. Do " +
  "not recompute houses or placements from dates, times, or places. ";

/**
 * Chart-reading lookup scope for a birth record. Readings live under
 * devices/{deviceId}/readings with auto-IDs (create-only), so the
 * meta.key string is the only thing binding a chart reading to the
 * chart it was written for:
 * - records with a chartEpoch (every save since the epoch landed)
 *   scope to that epoch — each onboarding mints a fresh one, so a
 *   reset plus re-onboarding never resurfaces earlier readings,
 *   even with identical birth data;
 * - legacy records without an epoch scope to their computed chart
 *   inputs, so a changed birth time still misses the old key.
 * Null birth (reset, pre-onboarding) has no scope and matches
 * nothing, so the chart view regenerates instead of re-serving.
 * Pure.
 */
export function chartKeyFor(birth: BirthData | null): string | null {
  if (!birth) return null;
  if (birth.chartEpoch) return `epoch:${birth.chartEpoch}`;
  return `chart:${birth.utcISO}|${birth.latitude}|${birth.longitude}`;
}

/** meta.key a chart reading is saved and looked up under. Pure. */
export function chartReadingKey(
  birth: BirthData | null,
  leaf: string,
): string | null {
  const scope = chartKeyFor(birth);
  return scope === null ? null : `${scope}/${leaf}`;
}

/** Leaf identifying the full chart reading within its scope. */
export const CHART_FULL_LEAF = "full";

/**
 * Output budget for the full chart reading, in tokens. The model
 * reasons before it writes, and the reasoning shares the same
 * budget as the prose: at the shared 1024-token default the
 * reasoning alone (~850–1,000 tokens) left only a few hundred
 * tokens of prose and the reading stopped mid-sentence —
 * finish_reason "length", reproduced Dec 5, 2026 through the
 * live shim. A complete full reading measured 1,567 tokens total
 * (reasoning + ~3,900 characters of prose, finish_reason "stop").
 * 3072 covers that with headroom and, at the Jetson's ~26 tok/s,
 * still lands well inside every timeout on the path.
 */
export const FULL_READING_MAX_TOKENS = 3072;

/**
 * Newest saved reading written for THIS birth record, or null when
 * nothing matches (reset, new epoch, changed birth time, or a
 * legacy bare-key reading from before scoped keys). Pure.
 */
export function findChartReading(
  items: Reading[],
  birth: BirthData | null,
  leaf: string,
): Reading | null {
  const want = chartReadingKey(birth, leaf);
  if (want === null) return null;
  return items.find((r) => r.meta.key === want) ?? null;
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
    CHART_NO_BARKER +
    CHART_GROUNDING +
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
    CHART_NO_BARKER +
    CHART_GROUNDING +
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
    CHART_NO_BARKER +
    CHART_GROUNDING +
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

/** One row of the houses menu: plain words, no glyph knowledge needed. */
export interface HouseMenuEntry {
  house: number;
  sign: string;
  glyph: string;
  occupantNames: string[];
}

/** The 12 Whole Sign houses in order, with occupants. Pure. */
export function houseMenuEntries(chart: NatalChart): HouseMenuEntry[] {
  const out: HouseMenuEntry[] = [];
  for (let house = 1; house <= 12; house++) {
    const signIndex = (chart.ascSignIndex + house - 1) % 12;
    out.push({
      house,
      sign: SIGNS[signIndex].name,
      glyph: SIGNS[signIndex].glyph,
      occupantNames: chart.bodies
        .filter((b) => b.house === house)
        .map((b) => b.planet.name),
    });
  }
  return out;
}

export function mountChartView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Your birth chart</p>
    <h1>Natal Chart</h1>
    <p class="lede">Your chart is calculated from your birth details.
    Tap a planet or a house to read what it means.</p>
  </header>

  <div id="chart-gate"></div>

  <section class="panel hidden" id="chart-result" aria-labelledby="h-wheel">
    <h2 id="h-wheel">Your wheel</h2>
    <p id="chart-meta" class="ephemeris-readout"></p>
    <div class="house-menu-row">
      <button type="button" class="ghost" id="house-toggle" aria-expanded="false" aria-controls="house-menu">Houses</button>
    </div>
    <div id="house-menu" class="house-menu hidden" role="listbox" aria-label="Choose a house"></div>
    <div id="wheel-wrap"></div>
    <p class="hint">Tap the wheel for houses, or a planet to highlight its aspects.</p>
    <p class="hint">ASC — Ascendant · MC — Midheaven</p>
  </section>

  <section class="panel hidden" id="chart-detail" aria-labelledby="h-detail">
    <h2 id="h-detail">Details</h2>
    <div id="detail-body"></div>
  </section>

  <section class="panel hidden" id="chart-full" aria-labelledby="h-full">
    <h2 id="h-full">Full reading <span id="full-badge"></span></h2>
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
  const houseMenu = root.querySelector("#house-menu")!;
  const houseToggle =
    root.querySelector<HTMLButtonElement>("#house-toggle")!;

  let chart: NatalChart | null = null;
  // Birth record the wheel was cast from; scopes every chart
  // reading lookup and save so a reset or changed birth time
  // never resurfaces an earlier chart's readings.
  let birthForKeys: BirthData | null = null;
  let selected: PlanetId | null = "sun";
  let selectedHouse: number | null = null;
  let interpToken = 0;
  let interpBusy = false;
  let fullBusy = false;
  const fullPanel = root.querySelector("#chart-full")!;
  const fullBadge = root.querySelector("#full-badge")!;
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
    markHouseMenu();
    renderDetail();
  }

  // Houses menu above the wheel: no more scrolling a full list.
  // Tapping the wheel background (or the Houses button) opens it;
  // picking a house updates the chart and its details show in the
  // panel directly below. Planet and house-number taps on the wheel
  // itself keep working — they never open the menu.
  function setMenuOpen(open: boolean): void {
    houseMenu.classList.toggle("hidden", !open);
    houseToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function buildHouseMenu(sel: NatalChart): void {
    houseMenu.replaceChildren();
    for (const entry of houseMenuEntries(sel)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.house = String(entry.house);
      btn.setAttribute("role", "option");
      btn.innerHTML = `<span class="house-name"></span><span class="house-sub"></span>`;
      btn.querySelector(".house-name")!.textContent =
        `${entry.glyph} House ${entry.house} · ${entry.sign}`;
      btn.querySelector(".house-sub")!.textContent =
        entry.occupantNames.length > 0
          ? entry.occupantNames.join(", ")
          : "No planets";
      btn.addEventListener("click", () => {
        onHouse(entry.house);
        setMenuOpen(false);
      });
      houseMenu.append(btn);
    }
    markHouseMenu();
  }

  function markHouseMenu(): void {
    houseMenu
      .querySelectorAll<HTMLButtonElement>("button")
      .forEach((btn) => {
        btn.classList.toggle(
          "sel",
          Number(btn.dataset.house) === selectedHouse,
        );
        btn.setAttribute(
          "aria-selected",
          Number(btn.dataset.house) === selectedHouse ? "true" : "false",
        );
      });
    if (selectedHouse !== null && chart) {
      const sign = SIGNS[houseSignIndex(selectedHouse)].name;
      houseToggle.textContent = `House ${selectedHouse} · ${sign}`;
    } else {
      houseToggle.textContent = "Houses";
    }
  }

  houseToggle.addEventListener("click", () => {
    setMenuOpen(houseMenu.classList.contains("hidden"));
  });
  (houseMenu as HTMLElement).addEventListener("keydown", (e) => {
    if (e.key === "Escape") setMenuOpen(false);
  });
  (wheelWrap as HTMLElement).addEventListener("click", (e) => {
    // Planet and house-number taps select directly; anything else
    // on the wheel toggles the houses menu above it.
    if ((e.target as Element).closest(".planet,.house")) return;
    setMenuOpen(houseMenu.classList.contains("hidden"));
  });

  function houseSignIndex(house: number): number {
    return (chart!.ascSignIndex + house - 1) % 12;
  }

  function interpLeaf(): { type: ReadingType; leaf: string; title: string } {
    if (selectedHouse !== null) {
      return {
        type: "chart-house",
        leaf: `house-${selectedHouse}`,
        title: `House ${selectedHouse}`,
      };
    }
    const pos = planetById(chart!, selected ?? "sun");
    return {
      type: "chart-planet",
      leaf: pos.planet.id,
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
          return `<li>${h.aspect.glyph} ${h.aspect.name} ${other.glyph} ${other.name}</li>`;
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
      ${others ? `<ul class="aspects">${others}</ul>` : "<p>No close aspects.</p>"}
      <h3>Moon</h3>
      <p>☽ ${current.moonPhaseName} · ${(current.moonIllumination * 100).toFixed(0)}% illuminated</p>`;
    }

    detailBody.innerHTML =
      head +
      middle +
      `
      <h3>Interpretation <span id="interp-badge"></span></h3>
      <div class="reading" id="interp-text"></div>
      <div class="row" id="interp-row"></div>
      <p class="form-error" id="interp-error" role="alert"></p>
    `;
    const badge = detailBody.querySelector("#interp-badge")!;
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
      interpText.textContent = cleanGeneratedText(r.text);
    }

    function showCloudLink(): void {
      if (token !== interpToken) return;
      interpRow.innerHTML =
        `<a class="ghost-link" href="#/settings">Allow online readings</a>`;
    }

    if (isModelBackendConfigured()) {
      const { type, leaf } = interpLeaf();
      const birth = birthForKeys;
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
        .then((items) => decideInterp(findChartReading(items, birth, leaf)))
        .catch(() => decideInterp(null));
    }

    async function runInterp(sel: NatalChart): Promise<void> {
      if (interpBusy) return;
      interpBusy = true;
      interpError.textContent = "";
      interpText.textContent = "Interpreting…";
      // The generation wait no code can shorten: lightning and mist
      // over the whole screen until the reading lands (or fails).
      const hideVeil = showWaitingVeil(root, "Interpreting…");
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
          const { type, leaf, title } = interpLeaf();
          const key = chartReadingKey(birthForKeys, leaf);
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
            model: "cloud",
            inferenceSource: reading.inferenceSource,
            meta: key === null ? {} : { key },
            createdAtMillis: Date.now(),
          };
          // Null scope (no birth on record) still displays the fresh
          // text — it just is not filed under any chart to resurface.
          if (key !== null) saved.id = await saveReading(saved);
          // The reading is here: the veil lifts as it shows.
          hideVeil();
          showSaved(saved);
        } catch (err) {
          interpText.textContent = "";
          interpError.textContent =
            friendlyCloudError(err);
      } finally {
        // Failures lift their veil here; the landing hide above
        // already ran for the success path.
        hideVeil();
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

  function showFull(r: Reading): void {
    fullBadge.innerHTML = `<span class="badge badge--in-cloud sm">IN_CLOUD</span>`;
    fullText.textContent = cleanGeneratedText(r.text);
  }

  async function runFull(sel: NatalChart): Promise<void> {
    if (fullBusy) return;
    fullBusy = true;
    fullError.textContent = "";
    fullText.textContent = "Writing your chart reading…";
    // The generation wait no code can shorten: lightning and mist
    // over the whole screen until the reading lands (or fails).
    const hideVeil = showWaitingVeil(root, "Writing your chart reading…");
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
        maxTokens: FULL_READING_MAX_TOKENS,
      });
      const key = chartReadingKey(birthForKeys, CHART_FULL_LEAF);
      const saved: Reading = {
        id: "",
        type: "chart-full",
        title: "Full chart reading",
        text: reading.text,
        model: "cloud",
        inferenceSource: reading.inferenceSource,
        meta: key === null ? {} : { key },
        createdAtMillis: Date.now(),
      };
      // Null scope (no birth on record) still displays the fresh
      // text — it just is not filed under any chart to resurface.
      if (key !== null) saved.id = await saveReading(saved);
      // The reading is here: the veil lifts as it shows.
      hideVeil();
      showFull(saved);
      // The reading now exists and is on display — the generate
      // button goes with it.
      btnFull.remove();
    } catch (err) {
      fullText.textContent = "";
      fullError.textContent =
        friendlyCloudError(err);
    } finally {
      // Failures lift their veil here; the landing hide above
      // already ran for the success path.
      hideVeil();
      fullBusy = false;
    }
  }

  function loadFullReading(sel: NatalChart): void {
    if (!isModelBackendConfigured()) return;
    const birth = birthForKeys;
    async function decideFull(items: Reading[]): Promise<void> {
      const prefs = await getPrefs();
      if (!root.isConnected) return;
      // Only a reading written for THIS chart resurfaces — a
      // reset, a new epoch, or a changed birth time misses and
      // regenerates instead of re-serving an earlier chart's text.
      const current = findChartReading(items, birth, CHART_FULL_LEAF);
      if (current) {
        showFull(current);
      }
      if (prefs.localOnly) {
        btnFull.outerHTML =
          `<a class="ghost-link" href="#/settings">Allow online readings</a>`;
        return;
      }
      if (current) {
        // A full reading for this chart is on display — the
        // generate button must not render. (The old
        // `parentElement.classList.add("hidden")` never hid it:
        // `.panel .row` outranks `.hidden`, so the button stayed
        // visible. Removal follows the same presence the app
        // already uses — a saved chart-full reading for this
        // chart's key.)
        btnFull.remove();
        return;
      }
      void runFull(sel);
    }
    void listReadings("chart-full", 20)
      .then((items) => decideFull(items))
      .catch(() => decideFull([]));
  }

  function cast(moment: BirthMoment, data: BirthData): void {
    const computed = computeChart(moment);
    chart = computed;
    birthForKeys = data;
    meta.textContent =
      `${data.placeLabel} · ${data.dateISO} ${data.timeHHMM} ` +
      `(UTC${data.offsetHours >= 0 ? "+" : ""}${data.offsetHours})`;
    result.classList.remove("hidden");
    detail.classList.remove("hidden");
    fullPanel.classList.remove("hidden");
    fullText.textContent = "";
    fullBadge.innerHTML = "";
    buildHouseMenu(computed);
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
        `first — your chart is based on the birth details you enter there.</p></section>`;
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
