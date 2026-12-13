/**
 * Step 3 interview: app-driven structured Q&A, one turn at a time.
 * Birth facts get a local acknowledgment (never sent anywhere); open
 * answers kick off a background Brassmaster reply that is spoken
 * aloud on landing — never shown, never blocking, dropped if the
 * user moves on before it lands.
 */
import {
  cardDisplayName,
  drawCards,
  SPREAD_POSITIONS,
  type Card,
} from "./deck";
import { backArt, getDeck, resolveArt } from "./decks";
import { fitFrameToImage } from "./card-fit";
import { startEntryWarmup, startTarotPregeneration } from "./entry-warmup";
import { tarotMeaning } from "./data/tarot-meanings";
import { isModelBackendConfigured } from "./model-backend";
import {
  BIRTH_MOMENT_PROMPT,
  BIRTH_PLACE_PROMPT,
  INTERVIEW_OPEN_QUESTIONS,
  TAROT_STEP_HEADING,
  interviewBirthSteps,
  type StepKind,
} from "./interview-steps";
import { loadGeo, searchGeo, type GeoHit } from "./geo";
import { askNano, askNanoStrict } from "./nano-chat";
import { getDeviceId } from "./readings";
import {
  cardsFromState,
  getTarotState,
  saveTarotState,
  todayISO,
} from "./tarot-state";
import {
  addTurn,
  clearTurns,
  getBirthData,
  getBirthMoment,
  getPrefs,
  getTurns,
  newTurnId,
  saveBirthData,
  savePrefs,
  type Turn,
} from "./store";
import { mountStargateDial } from "./stargate";
import { birthToUTC } from "./time";
import { voiceFor } from "./voice";

interface Step {
  kind: StepKind;
  prompt: string;
}

interface BatchPair {
  question: string;
  answer: string;
}

/**
 * Widths where the answer box can land below the fold as the thread
 * grows (matches the phone CSS breakpoint). The reveal scroll runs
 * only here; desktop keeps today's focus-only behavior. Pure.
 */
export const INTERVIEW_REVEAL_MOBILE_QUERY = "(max-width: 560px)";

/**
 * Primary control per interview step: what to bring into view, and
 * whether the step takes focus (text inputs only — the whole point
 * of those steps is typing the answer). Pure.
 */
export interface AskRevealPlan {
  selector: string;
  focus: boolean;
}

export function askRevealPlan(kind: StepKind | "complete"): AskRevealPlan {
  switch (kind) {
    case "open":
      return { selector: "#ask-text", focus: true };
    case "birth-place":
      return { selector: "#ask-place", focus: true };
    case "birth-moment":
      return { selector: "#ask-dial", focus: false };
    case "tarot":
      return { selector: "#ask-spread", focus: false };
    case "complete":
      return { selector: ".row", focus: false };
  }
}

/**
 * Geometry for the reveal scroll, in client coords. Tests feed
 * stubbed viewports; the view feeds live rects. Pure input.
 */
export interface AskScrollGeometry {
  controlTop: number;
  controlBottom: number;
  viewTop: number;
  viewHeight: number;
  navBottom: number;
}

/**
 * Page scroll delta (+down) bringing the ask control into the visible
 * band: centered between the sticky nav and the viewport bottom. The
 * caller feeds the *visual* viewport, which excludes the open
 * keyboard, so the box lands above it. Returns 0 when the control
 * already sits fully inside the band — no jitter on steps that fit.
 * A control taller than the band pins its top under the nav instead
 * of centering. Pure.
 */
export function askScrollDelta(g: AskScrollGeometry): number {
  const bandTop = Math.max(g.viewTop, g.navBottom);
  const bandBottom = g.viewTop + g.viewHeight;
  const margin = 8;
  const fullyInside =
    g.controlTop >= bandTop + margin && g.controlBottom <= bandBottom - margin;
  if (fullyInside) return 0;
  if (g.controlBottom - g.controlTop >= bandBottom - bandTop) {
    return Math.round(g.controlTop - bandTop);
  }
  const controlCenter = (g.controlTop + g.controlBottom) / 2;
  return Math.round(controlCenter - (bandTop + bandBottom) / 2);
}

function batchReplyPrompt(pairs: BatchPair[], voice: string): string {
  const qa = pairs
    .map((p, i) => `Question ${i + 1}: ${p.question}\nAnswer ${i + 1}: ${p.answer}`)
    .join("\n");
  const scope =
    pairs.length > 1
      ? "The user answered two intake questions. React to BOTH answers"
      : "The user answered an intake question. React to the answer";
  return (
    voice +
    "You are the Brassmaster hosting a fortune-booth intake.\n" +
    `${scope} in ONE short quip, 1-2 sentences (under 40 words), with a ` +
    `wink of booth-showman charm.\n${qa}\n` +
    "Do not ask another question; the app asks the next ones. " +
    "Do not repeat their words back verbatim."
  );
}

export function mountInterviewView(
  root: HTMLElement,
  opts: { onComplete?: () => void } = {},
): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Private intake · the Brassmaster hosts</p>
    <h1>Interview</h1>
    <p class="lede">One question at a time. Birth facts
    stay on this device.</p>
    <label class="toggle">
      <input type="checkbox" id="local-only" />
      <span>Keep everything on this device</span>
    </label>
    <p class="toggle-note" id="toggle-note"></p>
  </header>

  <section class="panel brass-stage" aria-label="Conversation">
    <div id="thread" class="thread"></div>
    <div id="ask"></div>
    <div class="row">
      <button type="button" class="ghost" id="btn-restart">Restart interview</button>
      <button type="button" class="ghost" id="btn-enter-booth">Enter Booth</button>
    </div>
  </section>
  `;

  const thread = root.querySelector("#thread")!;
  const ask = root.querySelector("#ask")!;
  const toggle = root.querySelector<HTMLInputElement>("#local-only")!;
  const toggleNote = root.querySelector("#toggle-note")!;
  let openSteps: Step[] = [];
  let birthSteps: Step[] = [];
  let birthAnswers = 0;
  let openAnswers = 0;
  let localOnly = false;
  let busy = false;
  let birthDraft: { dateISO?: string; timeHHMM?: string } = {};
  let birthSaved = false;

  function updateToggleNote(): void {
    toggleNote.textContent = localOnly
      ? "On: replies are only written when they can stay on this device."
      : "Off: replies are written by the Booth's model, reached through this site.";
  }

  toggle.addEventListener("change", () => {
    localOnly = toggle.checked;
    void getPrefs().then((prefs) => savePrefs({ ...prefs, localOnly }));
    updateToggleNote();
  });

  function bubble(turn: Turn): string {
    const cls = turn.role === "answer" ? "you" : "app";
    const who = turn.role === "answer" ? "You" : "";
    return `<div class="bubble ${cls}">${who ? `<span class="who">${who}</span>` : ""}<p></p></div>`;
  }

  function renderThread(turns: Turn[]): void {
    // Replies are spoken on landing but never shown in the
    // interview — questions and answers only.
    const shown = turns.filter((t) => t.role !== "reply");
    thread.innerHTML = shown.map(bubble).join("");
    const paras = thread.querySelectorAll(".bubble p");
    shown.forEach((t, i) => {
      paras[i].textContent = t.text;
    });
    thread.scrollTop = thread.scrollHeight;
  }

  function currentStep(): Step | null {
    if (!birthSaved && birthAnswers < birthSteps.length) {
      return birthSteps[birthAnswers];
    }
    return openAnswers < openSteps.length ? openSteps[openAnswers] : null;
  }

  function doneCount(): number {
    return birthAnswers + openAnswers;
  }

  /**
   * Mobile-only reveal: after a step renders, bring its primary
   * control into the visible viewport. Text inputs take focus first
   * (the keyboard starts opening), then the page scrolls against the
   * visual viewport — and re-scrolls once when the keyboard lands and
   * resizes it — so the box ends up fully visible above the keyboard.
   * Desktop returns right after the focus: no page scroll, exactly
   * today's behavior. The thread is never touched here.
   */
  function revealAskControl(kind: StepKind | "complete"): void {
    const plan = askRevealPlan(kind);
    const el = ask.querySelector<HTMLElement>(plan.selector);
    if (!el) return;
    if (plan.focus) el.focus({ preventScroll: true });
    if (!window.matchMedia(INTERVIEW_REVEAL_MOBILE_QUERY).matches) return;
    scrollAskIntoBand(el);
    if (!plan.focus || !window.visualViewport) return;
    // The keyboard opens after focus and shrinks the visual viewport;
    // re-scroll once it lands so the box stays above it. The timeout
    // drops the listener when no keyboard comes (hardware keys).
    const vv = window.visualViewport;
    let settled = false;
    const rescroll = (): void => {
      if (settled) return;
      settled = true;
      vv.removeEventListener("resize", rescroll);
      if (el.isConnected) scrollAskIntoBand(el);
    };
    vv.addEventListener("resize", rescroll);
    window.setTimeout(() => {
      if (settled) return;
      settled = true;
      vv.removeEventListener("resize", rescroll);
    }, 1200);
  }

  /** One reveal scroll against live rects; a no-op when settled. */
  function scrollAskIntoBand(el: HTMLElement): void {
    const r = el.getBoundingClientRect();
    const vv = window.visualViewport;
    const nav = document.querySelector(".topnav");
    const delta = askScrollDelta({
      controlTop: r.top,
      controlBottom: r.bottom,
      viewTop: vv ? vv.offsetTop : 0,
      viewHeight: vv ? vv.height : window.innerHeight,
      navBottom: nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0,
    });
    if (delta !== 0) window.scrollBy({ top: delta, behavior: "auto" });
  }

  function renderAsk(): void {
    const step = currentStep();
    if (!step) {
      if (doneCount() === 0) {
        ask.innerHTML = "";
        return;
      }
      ask.innerHTML = `
        <p class="hint">Interview complete — the booth is ready for you.</p>
        <div class="row">
          <button type="button" class="gold" id="btn-enter">Enter the booth →</button>
        </div>`;
      ask.querySelector("#btn-enter")!.addEventListener("click", () => {
        enterBooth();
      });
      revealAskControl("complete");
      return;
    }
    if (step.kind === "open") {
      ask.innerHTML = `
        <p class="ask-prompt"></p>
        <textarea id="ask-text" rows="3" placeholder="Take your time…"></textarea>
        <div class="row"><button type="button" class="gold" id="ask-send">Send</button></div>
        <p class="form-error" id="ask-error" role="alert"></p>`;
      ask.querySelector(".ask-prompt")!.textContent = step.prompt;
      const box = ask.querySelector<HTMLTextAreaElement>("#ask-text")!;
      ask.querySelector("#ask-send")!.addEventListener("click", () => {
        void submitOpen(box.value.trim());
      });
      box.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          void submitOpen(box.value.trim());
        }
      });
    } else if (step.kind === "birth-place") {
      ask.innerHTML = `
        <p class="ask-prompt"></p>
        <input id="ask-place" type="text" autocomplete="off" placeholder="City or US ZIP…" />
        <div id="ask-chips" class="chips"></div>
        <div class="row"><button type="button" class="gold" id="ask-send">Find</button></div>
        <p class="form-error" id="ask-error" role="alert"></p>`;
      ask.querySelector(".ask-prompt")!.textContent = step.prompt;
      const box = ask.querySelector<HTMLInputElement>("#ask-place")!;
      ask.querySelector("#ask-send")!.addEventListener("click", () => {
        void findPlace(box.value.trim());
      });
      box.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          void findPlace(box.value.trim());
        }
      });
    } else if (step.kind === "tarot") {
      ask.innerHTML = `
        <h2 class="ask-tarot-heading"></h2>
        <p class="hint">Three cards for the road ahead. Tap each to reveal it.</p>
        <div class="spread dealing" id="ask-spread"></div>
        <div class="row"><button type="button" class="gold hidden" id="ask-continue">Continue →</button></div>
        <p class="form-error" id="ask-error" role="alert"></p>`;
      ask.querySelector(".ask-tarot-heading")!.textContent = step.prompt;
      const spread = ask.querySelector("#ask-spread")!;
      const cont = ask.querySelector<HTMLButtonElement>("#ask-continue")!;
      // Same-day carry-through: the interview and the Tarot tab share
      // the daily spread store. When today's spread is already on the
      // table — dealt here or on the Tarot tab — the interview reuses
      // its cards and deck; otherwise it deals the same seeded daily
      // draw the Tarot tab's DRAW button deals, and persists it at
      // once so the Tarot tab restores these exact cards later today.
      const stored = getTarotState(todayISO());
      const restored = stored ? cardsFromState(stored) : null;
      const deck = stored && restored ? stored.deck : getDeck();
      // No-crop frames: the stylesheet's per-deck aspects key off this.
      root.dataset.deck = deck;
      const drawn: Card[] =
        restored ?? drawCards(`${getDeviceId()}:${todayISO()}`, 3);
      if (!stored || !restored) {
        saveTarotState({
          date: todayISO(),
          deck,
          cards: drawn.map((c) => ({ id: c.id, reversed: c.reversed })),
          revealed: [],
          reading: null,
        });
      }
      // The ritual always starts face-down, even when the stored
      // spread is already revealed — each reveal merges back into the
      // store (a union), never wiping what the Tarot tab saved.
      const revealed = new Set<number>();
      // The Tarot tab's reading starts generating on the first flip,
      // once per mount — later flips never re-fire it.
      let pregenStarted = false;
      function persistInterviewReveal(index: number): void {
        const cur = getTarotState(todayISO());
        if (!cur) {
          saveTarotState({
            date: todayISO(),
            deck,
            cards: drawn.map((c) => ({ id: c.id, reversed: c.reversed })),
            revealed: [...revealed].sort(),
            reading: null,
          });
          return;
        }
        // Only this deal merges back; a newer deal shuffled elsewhere
        // wins and is left alone.
        const sameDeal =
          cur.cards.length === drawn.length &&
          cur.cards.every(
            (c, j) => c.id === drawn[j].id && c.reversed === drawn[j].reversed,
          );
        if (!sameDeal) return;
        saveTarotState({
          ...cur,
          revealed: [...new Set([...cur.revealed, index])].sort(),
        });
      }
      drawn.forEach((card, i) => {
        const slot = document.createElement("div");
        slot.className = "card-slot";
        const label = document.createElement("p");
        label.className = "card-pos";
        label.textContent = SPREAD_POSITIONS[i];
        const flip = document.createElement("button");
        flip.type = "button";
        flip.className = "card-flip";
        flip.setAttribute("aria-label", `Reveal ${SPREAD_POSITIONS[i]} card`);
        const inner = document.createElement("div");
        inner.className = "card-inner";
        const backImg = document.createElement("img");
        backImg.className = "card-face card-back-img";
        backImg.src = backArt(deck);
        // Same treatment as the tarot spread: this port shows the
        // deck's own back only — no custom-back generation — so the
        // frame syncs straight to the deck back.
        fitFrameToImage(inner, backImg);
        backImg.alt = "";
        const front = document.createElement("img");
        front.className =
          "card-face card-front-img" + (card.reversed ? " reversed" : "");
        front.src = resolveArt(card, deck);
        front.alt = card.name;
        const meaning = document.createElement("p");
        meaning.className = "card-meaning hidden";
        meaning.textContent = tarotMeaning(card);
        // Reversed cards get a visible tag; upright cards get none.
        const tag = document.createElement("p");
        tag.className = "reversed-tag hidden";
        tag.textContent = "Reversed";
        inner.append(backImg, front);
        // Face-down frame follows the back's exact aspect.
        fitFrameToImage(inner, backImg);
        flip.append(inner);
        flip.addEventListener("click", () => {
          // Tapping an already-flipped card enlarges it again.
          if (revealed.has(i)) {
            showCardFocus(card);
            return;
          }
          revealed.add(i);
          persistInterviewReveal(i);
          // The Tarot tab opens on this reading: its text and voice
          // start generating on the first flip — while the ritual and
          // the rest of the interview run — instead of waiting for
          // Enter Booth. Enter Booth shares this same run.
          if (!pregenStarted) {
            pregenStarted = true;
            void startTarotPregeneration(drawn);
          }
          flip.classList.add("revealed");
          // Revealed frame follows the front's exact aspect.
          fitFrameToImage(inner, front);
          flip.setAttribute(
            "aria-label",
            `Enlarge ${SPREAD_POSITIONS[i]} card: ${card.name}`,
          );
          meaning.classList.remove("hidden");
          tag.classList.remove("hidden");
          showCardFocus(card);
          if (revealed.size === drawn.length) cont.classList.remove("hidden");
        });
        slot.append(label, flip, meaning);
        if (card.reversed) slot.append(tag);
        spread.append(slot);
      });
      // Same big-flip reveal as the tarot page: the card shows large
      // for a few seconds, then the overlay lifts and the small
      // revealed card sits in the spread.
      function showCardFocus(card: Card): void {
        root.querySelector(".card-focus")?.remove();
        const overlay = document.createElement("div");
        overlay.className = "card-focus";
        const img = document.createElement("img");
        img.src = resolveArt(card, deck);
        if (card.reversed) img.classList.add("reversed");
        img.alt = card.name;
        const caption = document.createElement("p");
        caption.textContent = card.name;
        overlay.append(img, caption);
        if (card.reversed) {
          const tag = document.createElement("p");
          tag.className = "reversed-tag";
          tag.textContent = "Reversed";
          overlay.append(tag);
        }
        overlay.addEventListener("click", () => overlay.remove());
        root.append(overlay);
        window.setTimeout(() => overlay.remove(), 2600);
      }
      window.setTimeout(() => spread.classList.remove("dealing"), 900);
      cont.addEventListener("click", () => {
        void submitTarot(drawn);
      });
    } else {
      ask.innerHTML = `
        <p class="ask-prompt"></p>
        <div id="ask-dial"></div>
        <div class="row"><button type="button" class="gold" id="ask-send">Save</button></div>
        <p class="form-error" id="ask-error" role="alert"></p>`;
      ask.querySelector(".ask-prompt")!.textContent = step.prompt;
      // No preset: the dial starts empty and the visitor sets every field.
      const dial = mountStargateDial(ask.querySelector("#ask-dial")!, null);
      ask.querySelector("#ask-send")!.addEventListener("click", () => {
        const v = dial.getValue();
        if (!v) {
          askError(
            "Set your birth date and time first - every field needs a value before you save.",
          );
          return;
        }
        const pad = (n: number): string => String(n).padStart(2, "0");
        void submitBirthMoment(
          `${v.year}-${pad(v.month)}-${pad(v.day)}`,
          `${pad(v.hour)}:${pad(v.minute)}`,
        );
      });
    }
    // Keyboard flow: the fresh answer box takes focus so the next
    // answer can be typed immediately after sending — and on mobile
    // the step's primary control scrolls into view above the keyboard.
    revealAskControl(step.kind);
  }

  function askError(message: string): void {
    const e = ask.querySelector("#ask-error");
    if (e) e.textContent = message;
  }

  async function record(
    role: Turn["role"],
    text: string,
    source?: string,
    step?: StepKind,
  ): Promise<void> {
    await addTurn({
      id: newTurnId(),
      role,
      text,
      inferenceSource: source,
      step,
      ts: Date.now(),
    });
    if (role === "answer") {
      if (step && step !== "open") birthAnswers++;
      else openAnswers++;
    }
    renderThread(await getTurns());
  }

  // Generation token: each new answer invalidates the previous
  // background batch. A batch that lands late is dropped, never queued.
  let replyToken = 0;
  // Answers pair up: one background call per two answers, one combined
  // quip spoken per batch. Never displayed — heard, not seen.
  let pendingPair: BatchPair[] = [];

  // Spoken delivery for a landed quip. Waits for a still-playing
  // question to finish — never talks over it — re-checking the drop
  // guards throughout; a quip that outwaits the cap is dropped, not
  // queued. Fire-and-forget: failures never block the interview.
  // The Brassmaster drop fires here too, the moment playback starts:
  // one drop per reply actually heard, never for a reply that stays
  // silent. The float stays up while the speech plays.
  async function kickBatch(
    token: number,
    batch: BatchPair[],
    strict: boolean,
  ): Promise<void> {
    const prefs = await getPrefs();
    const prompt = batchReplyPrompt(batch, voiceFor(prefs.roast));
    let reply: { text: string; inferenceSource: string };
    try {
      reply = strict ? await askNanoStrict(prompt) : await askNano(prompt, false);
    } catch {
      return;
    }
    if (token !== replyToken || !root.isConnected) return;
    await addTurn({
      id: newTurnId(),
      role: "reply",
      text: reply.text,
      inferenceSource: reply.inferenceSource,
      step: "open",
      ts: Date.now(),
    });
  }

  async function submitOpen(text: string): Promise<void> {
    if (busy || !text) return;
    const step = currentStep();
    if (!step || step.kind !== "open") return;
    busy = true;
    try {
      await record("question", step.prompt, undefined, "open");
      await record("answer", text, undefined, "open");
      renderAsk();
    } finally {
      busy = false;
    }
    // The next question is already up; this answer pairs with its
    // neighbor for one background call. A lone answer at completion
    // (odd count after a reload) flushes on its own.
    pendingPair.push({ question: step.prompt, answer: text });
    if (pendingPair.length >= 2 || currentStep() === null) {
      const batch = pendingPair;
      pendingPair = [];
      // The reply text is never displayed — it is saved as a turn
      // and feeds the summary; this port has no spoken delivery.
      void kickBatch(++replyToken, batch, localOnly);
    } else {
      replyToken++;
    }
  }

  async function submitBirthMoment(
    dateISO: string,
    timeHHMM: string,
  ): Promise<void> {
    if (busy) return;
    const step = currentStep();
    if (!step || step.kind !== "birth-moment") return;
    busy = true;
    try {
      birthDraft.dateISO = dateISO;
      birthDraft.timeHHMM = timeHHMM;
      await record("question", step.prompt, undefined, "birth-moment");
      await record("answer", `${dateISO} ${timeHHMM}`, undefined, "birth-moment");
      // Local acknowledgment only — birth facts are never sent anywhere.
      await record(
        "reply",
        "Noted.",
        undefined,
        "birth-moment",
      );
      renderAsk();
    } finally {
      busy = false;
    }
  }

  async function submitTarot(drawn: Card[]): Promise<void> {
    if (busy) return;
    const step = currentStep();
    if (!step || step.kind !== "tarot") return;
    busy = true;
    try {
      await record("question", step.prompt, undefined, "tarot");
      await record(
        "answer",
        drawn.map((c) => cardDisplayName(c)).join(" · "),
        undefined,
        "tarot",
      );
      await record(
        "reply",
        "The cards are noted.",
        undefined,
        "tarot",
      );
      renderAsk();
    } finally {
      busy = false;
    }
  }

  async function findPlace(query: string): Promise<void> {
    if (busy || query.length < 2) {
      askError("Type at least 2 characters.");
      return;
    }
    busy = true;
    try {
      const index = await loadGeo();
      const hits = searchGeo(index, query, 3);
      const chips = ask.querySelector("#ask-chips")!;
      chips.replaceChildren();
      if (hits.length === 0) {
        askError("No matching place — try another spelling, or pick a nearby city.");
        return;
      }
      // An exact 5-digit ZIP is unambiguous — confirm it and move on
      // instead of making the user pick from the list.
      if (/^\d{5}$/.test(query) && hits[0].kind === "zip" && hits[0].name === query) {
        busy = false;
        await confirmPlace(hits[0]);
        return;
      }
      for (const hit of hits) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ghost chip";
        btn.textContent =
          hit.kind === "zip" ? `${hit.name} · ${hit.sub}` : `${hit.name}, ${hit.sub}`;
        btn.addEventListener("click", () => void confirmPlace(hit));
        chips.append(btn);
      }
    } finally {
      busy = false;
    }
  }

  async function confirmPlace(hit: GeoHit): Promise<void> {
    if (busy) return;
    const step = currentStep();
    if (!step || step.kind !== "birth-place") return;
    if (!birthDraft.dateISO || !birthDraft.timeHHMM) return;
    busy = true;
    try {
      const resolved = birthToUTC(birthDraft.dateISO, birthDraft.timeHHMM, {
        mode: "city",
        tz: hit.tz,
      });
      await saveBirthData({
        dateISO: birthDraft.dateISO,
        timeHHMM: birthDraft.timeHHMM,
        utcISO: resolved.utc.toISOString(),
        offsetHours: Math.round(resolved.offsetHours * 100) / 100,
        latitude: hit.latitude,
        longitude: hit.longitude,
        placeLabel:
          hit.kind === "zip" ? `${hit.name} · ${hit.sub}` : `${hit.name}, ${hit.sub}`,
      });
      await record("question", step.prompt, undefined, "birth-place");
      await record(
        "answer",
        hit.kind === "zip" ? `${hit.name} · ${hit.sub}` : `${hit.name}, ${hit.sub}`,
        undefined,
        "birth-place",
      );
      await record(
        "reply",
        "Birth details saved.",
        undefined,
        "birth-place",
      );
      birthSaved = true;
      renderAsk();
    } catch (err) {
      askError(err instanceof Error ? err.message : String(err));
    } finally {
      busy = false;
    }
  }

  // Leave the interview for the booth at any point — from the
  // persistent footer button mid-flow or the completion screen.
  // Answers given so far stay saved. Every exit lands on Tarot
  // with background pre-generation already running.
  function enterBooth(): void {
    replyToken++;
    void startEntryWarmup();
    if (opts.onComplete) opts.onComplete();
    else window.location.hash = "#/tarot";
  }

  root.querySelector("#btn-enter-booth")!.addEventListener("click", () => {
    enterBooth();
  });

  root.querySelector("#btn-restart")!.addEventListener("click", () => {
    if (busy) return;
    replyToken++;
    pendingPair = [];
    void clearTurns().then(() => {
      birthAnswers = 0;
      openAnswers = 0;
      birthDraft = {};
      void boot();
    });
  });

  async function boot(): Promise<void> {
    const prefs = await getPrefs();
    localOnly = prefs.localOnly;
    toggle.checked = localOnly;
    updateToggleNote();
    const turns = await getTurns();
    // A wheel-confirmed moment skips the birth-moment step; the place
    // step still runs so full birth data gets completed.
    const moment = await getBirthMoment();
    if (moment) {
      birthDraft.dateISO = moment.dateISO;
      birthDraft.timeHHMM = moment.timeHHMM;
    }
    const prompts: Record<string, string> = {
      "birth-moment": BIRTH_MOMENT_PROMPT,
      tarot: TAROT_STEP_HEADING,
      "birth-place": BIRTH_PLACE_PROMPT,
    };
    birthSteps = interviewBirthSteps(!!moment).map((kind) => ({
      kind,
      prompt: prompts[kind],
    }));
    const birthKinds = new Set(birthSteps.map((s) => s.kind));
    const answerKinds = turns
      .filter((t) => t.role === "answer")
      .map((t) => t.step ?? "open");
    birthAnswers = answerKinds.filter((k) => birthKinds.has(k as StepKind)).length;
    openAnswers = answerKinds.filter((k) => k === "open").length;
    birthSaved = (await getBirthData()) !== null;
    // Rebuild an interrupted birth flow from recorded answers.
    for (const t of turns) {
      if (t.role !== "answer") continue;
      if (t.step === "birth-moment") {
        const [d, h] = t.text.split(" ");
        if (d) birthDraft.dateISO = d;
        if (h) birthDraft.timeHHMM = h;
      }
    }
    openSteps = INTERVIEW_OPEN_QUESTIONS.map((prompt) => ({
      kind: "open",
      prompt,
    }));
    renderThread(turns);
    if (!isModelBackendConfigured()) {
      ask.innerHTML = `<p class="hint">Replies aren't available right now — check Settings.</p>`;
      return;
    }
    renderAsk();
  }

  void boot();
}
