/**
 * Oracle tab: the on-device model answers first, cloud falls back.
 * The oracle picker (persisted, like the deck picker) chooses the
 * presentation — the Ouija board (default, unchanged spelling) or
 * the crystal ball (same answer logic, revealed in the mist). Only
 * the question travels — no birth data, no summary.
 */
import { assertNoLeaks, FLASH_MODEL, friendlyCloudError } from "./cloud";

import { isFirebaseConfigured } from "./firebase";
import { askNano, askNanoStrict } from "./nano-chat";
import { ORACLES, getOracle, setOracle, type OracleId } from "./oracle";
import { saveReading } from "./readings";
import { getBirthData, getPrefs } from "./store";
import { ouijaExamples, voiceFor } from "./voice";

const ROW_TOP = "ABCDEFGHIJKLM".split("");
const ROW_MID = "NOPQRSTUVWXYZ".split("");
const ROW_NUM = "1234567890".split("");

export function buildOuijaInput(question: string, roast: boolean): string {
  return (
    voiceFor(roast) +
    "Answer this oracle question with exactly one short phrase of " +
    "1-4 words, at most 14 characters including spaces, letters A-Z " +
    "and spaces only, no punctuation, no explanations. Count the " +
    "characters before answering: 14 maximum. Never end mid-word — " +
    "shorten the phrase instead. The answer must directly answer the " +
    "question — no random nouns, no non-sequiturs.\n" +
    "Examples:\n" +
    ouijaExamples(roast) +
    "\n" +
    `Question:\n"${question}"\n`
  );
}

export function spellable(text: string): string {
  const clean = text
    .toUpperCase()
    .replace(/[^A-Z ]/g, "")
    .trim()
    .replace(/\s+/g, " ");
  if (clean.length <= 14) return clean;
  // Never strand a word fragment on the board: keep whole words that fit.
  const words = clean.split(" ");
  let out = "";
  for (const w of words) {
    const next = out === "" ? w : `${out} ${w}`;
    if (next.length > 14) break;
    out = next;
  }
  return out === "" ? clean.slice(0, 14) : out;
}

export function mountOuijaView(root: HTMLElement): void {
  const oracle: OracleId = getOracle();
  const isCrystal = oracle === "crystal";

  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">${isCrystal ? "The mist knows · the Brassmaster reveals" : "The board knows · the Brassmaster spells"}</p>
    <h1>Oracle</h1>
    <p class="lede">Ask one question. The on-device model answers in a
    single short phrase — then ${
      isCrystal
        ? "the mists part and the crystal ball shows it."
        : "the planchette moves itself to spell it."
    }</p>
  </header>

  <section class="panel" aria-label="Oracle">
    <h2>Choose your oracle</h2>
    <div class="deck-row oracle-row" id="oracle-row"></div>
  </section>

  <section class="panel" aria-label="Ask">
    <form id="ouija-form" class="form-grid">
      <label class="span">Your question
        <input id="o-question" type="text" maxlength="140" autocomplete="off"
          placeholder="Should I take the new job?" />
      </label>
      <div class="row span">
        <button type="submit" class="gold">Ask the ${isCrystal ? "crystal" : "board"}</button>
      </div>
      <p class="form-error span" id="ouija-error" role="alert"></p>
    </form>
  </section>

  ${
    isCrystal
      ? `
  <section class="panel" aria-label="Crystal ball">
    <div class="crystal-wrap" id="crystal-wrap">
      <div class="crystal-stage">
        <img class="crystal-photo" src="/crystal-ball.png" alt="" aria-hidden="true" />
        <div class="crystal-orb" id="orb" aria-hidden="true">
          <div class="crystal-mist"></div>
          <div class="crystal-shine"></div>
        </div>
        <div class="crystal-base" aria-hidden="true"></div>
      </div>
    </div>
    <p class="spelled crystal-spelled" id="spelled" aria-live="polite"></p>
    <p class="source-line"><span id="ouija-badge"></span> <span class="model-note" id="ouija-model"></span></p>
  </section>
  `
      : `
  <section class="panel" aria-label="Board">
    <div class="ouija-board" id="board">
      <div class="ouija-word yes">YES</div>
      <div class="ouija-word no">NO</div>
      <div class="ouija-row" id="row-top"></div>
      <div class="ouija-row" id="row-mid"></div>
      <div class="ouija-row" id="row-num"></div>
      <div class="ouija-word goodbye">GOODBYE</div>
      <div class="planchette hidden" id="planchette" aria-hidden="true"></div>
    </div>
    <p class="spelled" id="spelled" aria-live="polite"></p>
    <p class="source-line"><span id="ouija-badge"></span> <span class="model-note" id="ouija-model"></span></p>
  </section>
  `
  }
  `;

  // Oracle picker: same persisted pattern as the deck picker.
  const oracleRow = root.querySelector("#oracle-row")!;
  for (const o of ORACLES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "deck-card" + (oracle === o.id ? " current" : "");
    btn.innerHTML = `<span class="deck-name"></span><span class="deck-blurb"></span>`;
    btn.querySelector(".deck-name")!.textContent = o.name;
    btn.querySelector(".deck-blurb")!.textContent = o.blurb;
    btn.addEventListener("click", () => {
      if (getOracle() === o.id) return;
      setOracle(o.id);
      mountOuijaView(root);
    });
    oracleRow.append(btn);
  }

  const form = root.querySelector<HTMLFormElement>("#ouija-form")!;
  const input = root.querySelector<HTMLInputElement>("#o-question")!;
  const errBox = root.querySelector("#ouija-error")!;
  const spelled = root.querySelector("#spelled")!;
  const ouijaBadge = root.querySelector("#ouija-badge")!;
  const ouijaModel = root.querySelector("#ouija-model")!;

  const board = root.querySelector("#board");
  const planchette = root.querySelector<HTMLElement>("#planchette");
  const orb = root.querySelector("#orb");
  const cells = new Map<string, HTMLElement>();
  if (!isCrystal && board) {
    const fillRow = (id: string, chars: string[]): void => {
      const row = root.querySelector(`#${id}`)!;
      for (const ch of chars) {
        const cell = document.createElement("span");
        cell.className = "ouija-cell";
        cell.textContent = ch;
        cell.dataset.char = ch;
        row.append(cell);
        cells.set(ch, cell);
      }
    };
    fillRow("row-top", ROW_TOP);
    fillRow("row-mid", ROW_MID);
    fillRow("row-num", ROW_NUM);
  }

  let busy = false;
  let runToken = 0;

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  function centerOf(el: HTMLElement): [number, number] {
    const b = board!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return [r.left - b.left + r.width / 2, r.top - b.top + r.height / 2];
  }

  function placePlanchette(x: number, y: number, instant: boolean): void {
    planchette!.classList.toggle("no-anim", instant || reducedMotion);
    planchette!.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }

  // Reduced motion kills the glide (instant jumps) but never the
  // sequencing: letters always land one by one at a readable pace.
  const sleep = (ms: number): Promise<void> =>
    new Promise((r) => setTimeout(r, ms));

  async function spell(answer: string, token: number): Promise<void> {
    // Center the board first so the whole spelling is watched.
    board!.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "center",
    });
    await sleep(600);
    if (token !== runToken) return;
    planchette!.classList.remove("hidden");
    const rect = board!.getBoundingClientRect();
    placePlanchette(rect.width / 2, rect.height - 24, true);
    spelled.textContent = "";
    await sleep(1000);
    // Roughly one letter every 1.5 seconds: glide, land, flash the
    // cell, then a readable beat before the next move.
    for (const ch of answer) {
      if (token !== runToken) return;
      if (ch === " ") {
        await sleep(650);
        spelled.textContent += " ";
        continue;
      }
      const cell = cells.get(ch);
      if (!cell) continue;
      const [x, y] = centerOf(cell);
      placePlanchette(x, y, false);
      await sleep(950);
      if (token !== runToken) return;
      spelled.textContent += ch;
      cell.classList.add("landed");
      await sleep(650);
      cell.classList.remove("landed");
    }
    if (token !== runToken) return;
    const bye = board!.querySelector<HTMLElement>(".goodbye")!;
    const [x, y] = centerOf(bye);
    placePlanchette(x, y, false);
    await sleep(900);
  }

  // Crystal reveal: same answer, different presentation. The orb
  // swirls, the mists part, and the answer forms letter by letter
  // at the same readable pace as the board spelling.
  async function revealInOrb(answer: string, token: number): Promise<void> {
    orb!.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "center",
    });
    spelled.textContent = "";
    orb!.classList.add("scrying");
    await sleep(reducedMotion ? 0 : 1200);
    if (token !== runToken) return;
    orb!.classList.add("parted");
    await sleep(reducedMotion ? 0 : 600);
    if (token !== runToken) return;
    for (const ch of answer) {
      if (token !== runToken) return;
      spelled.textContent += ch;
      if (ch !== " ") await sleep(reducedMotion ? 0 : 650);
      else await sleep(reducedMotion ? 0 : 650);
    }
    if (token !== runToken) return;
    await sleep(reducedMotion ? 0 : 900);
    orb!.classList.remove("scrying");
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy) return;
    const question = input.value.trim();
    if (!question) {
      errBox.textContent = isCrystal
        ? "Ask the crystal something first."
        : "Ask the board something first.";
      return;
    }
    if (!isFirebaseConfigured()) {
      errBox.textContent = "Link Firebase to enable readings (see Settings).";
      return;
    }
    busy = true;
    const token = ++runToken;
    errBox.textContent = "";
    ouijaBadge.innerHTML = "";
    ouijaModel.textContent = "";
    spelled.textContent = isCrystal ? "Gazing into the mist…" : "Reaching spirits…";
    void (async () => {
      try {
        const [birth, prefs] = await Promise.all([getBirthData(), getPrefs()]);
        const input = buildOuijaInput(question, prefs.roast);
        assertNoLeaks(question, birth);
        const reply = prefs.localOnly
          ? await askNanoStrict(input)
          : await askNano(input, false);
        const onDevice = reply.inferenceSource === "on_device";
        const answer = spellable(reply.text);
        if (!answer) throw new Error(isCrystal
          ? "The mists stayed dark — ask again."
          : "The board stayed silent — ask again.");
        await saveReading({
          type: "ouija",
          title: `Ouija: ${question.slice(0, 80)}`,
          text: `${question}\n→ ${answer}`,
          model: onDevice ? "on-device" : FLASH_MODEL,
          inferenceSource: reply.inferenceSource,
          meta: {},
        });
        if (token !== runToken) return;
        ouijaBadge.innerHTML = onDevice
          ? `<span class="badge badge--on-device sm">ON_DEVICE</span>`
          : `<span class="badge badge--in-cloud sm">IN_CLOUD</span>`;
        ouijaModel.textContent = onDevice ? "on-device" : FLASH_MODEL;
        if (isCrystal) await revealInOrb(answer, token);
        else await spell(answer, token);
      } catch (err) {
        if (token === runToken) {
          errBox.textContent = friendlyCloudError(err);
        }
      } finally {
        if (token === runToken) busy = false;
      }
    })();
  });
}
