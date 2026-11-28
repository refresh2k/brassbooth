/**
 * Oracle tab: the on-device model answers first, cloud falls back.
 * The oracle picker (persisted, like the deck picker) chooses the
 * presentation — the crystal ball (default, revealed in the mist),
 * the Ouija board (same answer logic, unchanged spelling), or Ask
 * the Brassmaster (he answers directly, in full sentences). Only
 * the question travels — no birth data, no summary.
 */
import { showStageAnimated, showStageStill } from "./brassmaster-stage";
import { cleanGeneratedText } from "./clean-text";
import { assertNoLeaks, friendlyCloudError } from "./cloud";

import { isFirebaseConfigured } from "./firebase";
import { askNano, askNanoStrict } from "./nano-chat";
import { ORACLES, getOracle, setOracle, type OracleId } from "./oracle";
import { saveReading } from "./readings";
import {
  mountSpeechHighlight,
  renderSpokenSentences,
  sentenceWeights,
  tokenizeSpokenSentences,
} from "./speech-highlight";
import { getBirthData, getPrefs } from "./store";
import { mountTtsControl, type TtsControlHandle } from "./tts-control";
import { isSpeaking, speechProgress } from "./tts";
import { ouijaExamples, voiceFor } from "./voice";
import { showWaitingVeil } from "./waiting-veil";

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

/**
 * Brassmaster input: the question plus an instruction that he
 * answers directly in his own voice — a few full sentences of
 * spoken lines only, no stage directions and no asterisk
 * narration. The roast preference rides in the voice, exactly as
 * it does for the board.
 */
export function buildBrassmasterInput(question: string, roast: boolean): string {
  return (
    voiceFor(roast) +
    "Answer this question directly in your own voice, as the " +
    "Brassmaster speaking face to face with the asker: a few full " +
    "sentences of spoken lines only — no stage directions and no " +
    "asterisk narration, no board spelling, no orb. The answer must " +
    "directly answer the question — no random nouns, no non-sequiturs.\n" +
    `Question:\n"${question}"\n`
  );
}

/**
 * Crystal ball answer sizing: the on-ball text steps DOWN through a
 * small set of sizes as the answer grows — xl 24px, lg 20px, md 16px,
 * sm 14px, to an xs 12px floor (see .crystal-answer in style.css).
 * Past the floor the text box scrolls internally inside the orb
 * instead of spilling onto the rim. Real crystal answers are
 * spellable() phrases (at most 14 chars), so they always land on xl;
 * the lower steps are fallback capacity for longer text. Pure.
 */
export type CrystalAnswerSize = "xl" | "lg" | "md" | "sm" | "xs";

export function crystalAnswerSize(length: number): CrystalAnswerSize {
  if (length <= 14) return "xl";
  if (length <= 48) return "lg";
  if (length <= 90) return "md";
  if (length <= 120) return "sm";
  return "xs";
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
  const isBrassmaster = oracle === "brassmaster";

  const eyebrow = isBrassmaster
    ? "Face to face if you dare"
    : isCrystal
      ? "The mist knows and reveals"
      : "The board knows and spells";
  const ledeTail = isBrassmaster
    ? "Ask one question. The Brassmaster answers himself, in his own voice — a few full sentences, face to face."
    : `Ask one question, and the answer appears in a single short phrase — ${
      isCrystal
        ? "the mists part and the crystal ball shows it."
        : "the planchette moves itself to spell it."
    }`;
  const askLabel = isBrassmaster
    ? "Ask the Brassmaster"
    : isCrystal
      ? "Ask the crystal"
      : "Ask the board";

  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">${eyebrow}</p>
    <h1>Oracle</h1>
    <p class="lede">${ledeTail}</p>
  </header>

  <section class="panel" aria-label="Oracle">
    <h2>Choose your oracle</h2>
    <div class="form-grid">
      <label class="span">Oracle
        <select id="oracle-select" aria-label="Choose your oracle"></select>
      </label>
    </div>
    <p class="picker-blurb" id="oracle-blurb"></p>
  </section>

  <section class="panel" aria-label="Ask">
    <h2>Your question</h2>
    <form id="ouija-form" class="form-grid">
      <label class="span">
        <input id="o-question" type="text" maxlength="140" autocomplete="off"
          aria-label="Your question" placeholder="Should I take the new job?" />
      </label>
      <div class="row span center">
        <button type="submit" class="gold">${askLabel}</button>
      </div>
      <p class="form-error span" id="ouija-error" role="alert"></p>
    </form>
  </section>

  ${
    isBrassmaster
      ? `
  <section class="panel brassmaster-panel" aria-label="The Brassmaster">
    <div class="brassmaster-stage" id="brassmaster-stage">
      <img class="brassmaster-still" src="/assets/brassmaster-still.png" alt="The Brassmaster" />
      <img class="brassmaster-live hidden" src="/assets/brassmaster.gif" alt="" aria-hidden="true" />
      <div class="brass-placeholder hidden">The Brassmaster</div>
    </div>
    <p class="brassmaster-speech" id="spelled" aria-live="polite"></p>
    <div id="tts-slot"></div>
    <p class="source-line"><span id="ouija-badge"></span></p>
  </section>
  `
      : isCrystal
        ? `
  <section class="panel" aria-label="Crystal ball">
    <div class="crystal-wrap" id="crystal-wrap">
      <div class="crystal-stage">
        <img class="crystal-photo" src="/crystal-ball.png" alt="" aria-hidden="true" />
        <div class="crystal-orb" id="orb">
          <div class="crystal-mist" aria-hidden="true"></div>
          <p class="crystal-answer" id="spelled" aria-live="polite"></p>
          <div class="crystal-shine" aria-hidden="true"></div>
        </div>
        <div class="crystal-base" aria-hidden="true"></div>
      </div>
    </div>
    <p class="source-line"><span id="ouija-badge"></span></p>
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
    <p class="source-line"><span id="ouija-badge"></span></p>
  </section>
  `
  }
  `;

  // Oracle picker: a dropdown listing every oracle, same
  // persisted pattern as the deck picker. The current oracle's
  // blurb shows under the select; changing it persists and
  // remounts, exactly as the card buttons did.
  const oracleSelect =
    root.querySelector<HTMLSelectElement>("#oracle-select")!;
  const oracleBlurb = root.querySelector("#oracle-blurb")!;
  for (const o of ORACLES) {
    const opt = document.createElement("option");
    opt.value = o.id;
    opt.textContent = o.name;
    oracleSelect.append(opt);
  }
  oracleSelect.value = oracle;
  oracleBlurb.textContent =
    ORACLES.find((o) => o.id === oracle)?.blurb ?? "";
  oracleSelect.addEventListener("change", () => {
    const id = oracleSelect.value as OracleId;
    if (getOracle() === id) return;
    setOracle(id);
    mountOuijaView(root);
  });

  const form = root.querySelector<HTMLFormElement>("#ouija-form")!;
  const input = root.querySelector<HTMLInputElement>("#o-question")!;
  const errBox = root.querySelector("#ouija-error")!;
  const spelled = root.querySelector<HTMLElement>("#spelled")!;
  const ouijaBadge = root.querySelector("#ouija-badge")!;

  const board = root.querySelector("#board");
  const planchette = root.querySelector<HTMLElement>("#planchette");
  const orb = root.querySelector("#orb");
  const cells = new Map<string, HTMLElement>();
  if (!isCrystal && !isBrassmaster && board) {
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

  // Brassmaster-only voice staging. The stage shows the still frame
  // while idle, while the answer generates, and after speech ends;
  // the animated GIF swaps in only while the voice actually plays.
  // The Ouija and Crystal branches have no stage, no control, and no
  // auto-speech — they keep their exact current behavior.
  let lastAnswer = "";
  let highlightWeights: number[] = [];
  let tts: TtsControlHandle | null = null;
  const stage = root.querySelector("#brassmaster-stage");
  const stillImg = root.querySelector<HTMLImageElement>(".brassmaster-still");
  const liveImg = root.querySelector<HTMLImageElement>(".brassmaster-live");

  // Thin wrappers over the shared stage helpers: same toggle, and
  // the stage-mount guard stays here in the view.
  function showStill(): void {
    if (!stage) return;
    showStageStill(stillImg, liveImg);
  }

  function showAnimated(): void {
    if (!stage) return;
    showStageAnimated(stillImg, liveImg);
  }

  if (isBrassmaster && stage) {
    tts = mountTtsControl(root.querySelector("#tts-slot")!, {
      getText: () => lastAnswer,
    });
    // Sentence glow: while the Brassmaster speaks his answer, the
    // sentence he is saying lights up in the speech panel.
    mountSpeechHighlight(
      spelled,
      () => [...spelled.querySelectorAll(".s")],
      () => highlightWeights,
      speechProgress,
    );
    // Either image failing to load removes itself; when both are
    // gone the interview's placeholder treatment shows instead —
    // never a broken-image icon.
    const maybePlaceholder = (): void => {
      if (!stillImg?.isConnected && !liveImg?.isConnected) {
        stage
          .querySelector(".brass-placeholder")
          ?.classList.remove("hidden");
      }
    };
    stillImg?.addEventListener("error", () => {
      stillImg.remove();
      maybePlaceholder();
    });
    liveImg?.addEventListener("error", () => {
      liveImg.remove();
      maybePlaceholder();
    });
    showStill();
    // The stage follows live speech, whatever started it — the
    // answer auto-speak, an unmute replay, or the Listen tap. Speech
    // swaps in the GIF at once; the way back to the still needs two
    // consecutive quiet reads so a slow start never flickers. The
    // swap is speaking-state feedback, so it tracks speech even when
    // the OS prefers reduced motion — gating it left the still up
    // while the voice played on such desktops. Only the decorative
    // motion (reveal pacing, smooth scroll) honors that preference.
    // The tick retires itself when the view unmounts, like the control.
    let quietReads = 2;
    const stageTimer = window.setInterval(() => {
      if (!stage.isConnected) {
        window.clearInterval(stageTimer);
        return;
      }
      if (isSpeaking()) {
        quietReads = 0;
        showAnimated();
      } else {
        quietReads += 1;
        if (quietReads >= 2) showStill();
      }
    }, 250);
  }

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
  // ON the ball itself, at the same readable pace as the board
  // spelling. The size step fits the answer to the orb; .revealed
  // fades the words in with the parting mist rather than snapping
  // them on (the fade is CSS, so reduced motion still lands clean).
  async function revealInOrb(answer: string, token: number): Promise<void> {
    orb!.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "center",
    });
    spelled.textContent = "";
    spelled.className = `crystal-answer crystal-a-${crystalAnswerSize(answer.length)}`;
    orb!.classList.add("scrying");
    await sleep(reducedMotion ? 0 : 1200);
    if (token !== runToken) return;
    orb!.classList.add("parted");
    spelled.classList.add("revealed");
    await sleep(reducedMotion ? 0 : 600);
    if (token !== runToken) return;
    const box = spelled as HTMLElement;
    for (const ch of answer) {
      if (token !== runToken) return;
      spelled.textContent += ch;
      // A long answer grows past the orb's text box: keep the newest
      // letters in view as they form. Real answers (at most 14 chars)
      // never reach the scrollable sizes; this only bites for longer
      // text at the floor size.
      box.scrollTop = box.scrollHeight;
      if (ch !== " ") await sleep(reducedMotion ? 0 : 650);
      else await sleep(reducedMotion ? 0 : 650);
    }
    if (token !== runToken) return;
    await sleep(reducedMotion ? 0 : 900);
    orb!.classList.remove("scrying");
  }

  // Brassmaster reveal: neither board nor orb. The answer
  // arrives in the speech panel sentence by sentence at a readable
  // pace — the same spotlight spans the voice glow moves along, so
  // the reveal and the highlight share one plate; reduced motion
  // lands the whole answer at once.
  async function revealSpeech(answer: string, token: number): Promise<void> {
    spelled.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "center",
    });
    spelled.replaceChildren();
    const tokens = tokenizeSpokenSentences(answer);
    highlightWeights = sentenceWeights(
      tokens.filter((t) => t.isSentence).map((t) => t.text),
    );
    if (reducedMotion) {
      if (token === runToken) renderSpokenSentences(spelled, answer);
      return;
    }
    await sleep(600);
    if (token !== runToken) return;
    for (const t of tokens) {
      if (token !== runToken) return;
      if (t.isSentence) {
        const span = document.createElement("span");
        span.className = "s";
        span.textContent = t.text;
        spelled.append(span);
      } else {
        spelled.append(t.text);
      }
      await sleep(t.text.length * 18);
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy) return;
    const question = input.value.trim();
    if (!question) {
      errBox.textContent = isBrassmaster
        ? "Ask the Brassmaster something first."
        : isCrystal
          ? "Ask the crystal something first."
          : "Ask the board something first.";
      return;
    }
    if (!isFirebaseConfigured()) {
      errBox.textContent = "Readings aren't available right now — check Settings.";
      return;
    }
    busy = true;
    const token = ++runToken;
    // A new question silences the Brassmaster mid-sentence and parks
    // the stage back on the still frame.
    if (isBrassmaster) {
      tts?.stop();
      showStill();
      highlightWeights = [];
    }
    errBox.textContent = "";
    ouijaBadge.innerHTML = "";
    spelled.textContent = isBrassmaster
      ? "The Brassmaster clears his throat…"
      : isCrystal
        ? ""
        : "Reaching spirits…";
    if (isCrystal) {
      // Waiting state: mist only, no text. The old answer hides at
      // once and the mist closes again until the reveal parts it.
      spelled.className = "crystal-answer";
      orb?.classList.remove("scrying", "parted");
    }
    // The generation wait no code can shorten: lightning and mist
    // over the whole screen until the answer lands (or fails). Each
    // run owns its veil; the hide call is idempotent, so the landing
    // hide below and the finally hide together cover every exit.
    const hideVeil = showWaitingVeil(
      root,
      isBrassmaster
        ? "The Brassmaster considers…"
        : isCrystal
          ? "The mists gather…"
          : "Reaching spirits…",
    );
    void (async () => {
      try {
        const [birth, prefs] = await Promise.all([getBirthData(), getPrefs()]);
        const input = isBrassmaster
          ? buildBrassmasterInput(question, prefs.roast)
          : buildOuijaInput(question, prefs.roast);
        assertNoLeaks(question, birth);
        const reply = prefs.localOnly
          ? await askNanoStrict(input)
          : await askNano(input, false);
        const onDevice = reply.inferenceSource === "on_device";
        // The Brassmaster speaks full sentences: never board-shaped,
        // but cleaned through the shared stage-directions cleaner
        // like every other generated text.
        const answer = isBrassmaster
          ? cleanGeneratedText(reply.text)
          : spellable(reply.text);
        if (!answer) throw new Error(isBrassmaster
          ? "The Brassmaster stayed silent — ask again."
          : isCrystal
            ? "The mists stayed dark — ask again."
            : "The board stayed silent — ask again.");
        await saveReading({
          type: "ouija",
          title: `${isBrassmaster ? "Brassmaster" : "Oracle"}: ${question.slice(0, 80)}`,
          text: `${question}\n→ ${answer}`,
          model: onDevice ? "on-device" : "cloud",
          inferenceSource: reply.inferenceSource,
          meta: {},
        });
        // A new question — or leaving for another tab — retires this
        // run: a late answer must neither paint nor speak on a
        // departed plate (routes share one #view, so the token alone
        // cannot prove this mount is still up).
        if (token !== runToken || !spelled.isConnected) return;
        // The answer is here: the veil lifts before the reveal plays.
        hideVeil();
        ouijaBadge.innerHTML = onDevice
          ? `<span class="badge badge--on-device sm">ON_DEVICE</span>`
          : `<span class="badge badge--in-cloud sm">IN_CLOUD</span>`;
        if (isBrassmaster) {
          // The Brassmaster reads his answer aloud through the shared
          // voice path (mute pref respected inside). Fire-and-forget:
          // speech never blocks or delays the typed text. Once
          // playback actually starts the GIF swaps in at once — on
          // every platform, reduced motion or not, since the swap is
          // speaking-state feedback; the stage poller below then
          // keeps it there until the voice ends.
          lastAnswer = answer;
          tts
            ?.speak(answer)
            .then((result) => {
              if (result === "spoken" && token === runToken) {
                showAnimated();
              }
            });
          await revealSpeech(answer, token);
        } else if (isCrystal) await revealInOrb(answer, token);
        else await spell(answer, token);
      } catch (err) {
        if (token === runToken) {
          // The empty-answer notes below are already plain user copy —
          // they bypass the error translator, which only handles
          // service failures.
          const msg = err instanceof Error ? err.message : String(err);
          errBox.textContent = /ask again\.$/.test(msg)
            ? msg
            : friendlyCloudError(err);
        }
      } finally {
        // Retired runs and failures lift their own veil here; the
        // landing hide above already ran for the reveal path.
        hideVeil();
        if (token === runToken) busy = false;
      }
    })();
  });
}
