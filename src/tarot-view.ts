/**
 * Step 4 Tarot screen: seeded 3-card draw (past/present/future),
 * tap-to-reveal, one cloud interpretation (per-card + overall).
 */
import {
  cardDisplayName,
  drawCards,
  drawRandom,
  SPREAD_POSITIONS,
  type Card,
} from "./deck";
import { tarotMeaning } from "./data/tarot-meanings";
import { assertCloudAllowed, cloudGenerate, friendlyCloudError } from "./cloud";
import { cleanGeneratedText } from "./clean-text";
import { backSrc } from "./card-back";
import {
  backArt,
  DECKS,
  getDeck,
  resolveArt,
  setDeck,
  type DeckId,
} from "./decks";
import { isFirebaseConfigured } from "./firebase";
import {
  getDeviceId,
  listReadings,
  saveReading,
  tarotCardsMeta,
  type Reading,
} from "./readings";
import { getBirthData, getPrefs, getSummary } from "./store";
import { voiceFor } from "./voice";

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function buildTarotInput(
  summary: string | null,
  cards: Card[],
  voice: string,
): string {
  const spread = cards
    .map((c, i) => `- ${SPREAD_POSITIONS[i]}: ${cardDisplayName(c)}`)
    .join("\n");
  return (
    voice +
    "Interpret this past/present/future spread in three short per-card " +
    "paragraphs followed by one overall synthesis paragraph (200-300 " +
    "words total, second person, no AI disclaimers).\n\n" +
    `Cards:\n${spread}\n\n` +
    "A card marked (reversed) shows its shadow side: blocked, delayed, " +
    "or turned inward. Read every reversed card as reversed, never as " +
    "upright; read unmarked cards as upright.\n\n" +
    (summary ? `Seeker's approved profile:\n${summary}\n` : "") +
    "\n"
  );
}

export function mountTarotView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Past · Present · Future</p>
    <h1>Tarot</h1>
    <p class="lede">A seeded daily draw from the 78. Tap each card to
    reveal it — with cloud mode on, the reading writes itself once
    all three are up.</p>
  </header>

  <section class="panel" aria-label="Decks">
    <h2>Decks</h2>
    <div class="deck-picker">
      <button type="button" class="deck-toggle" id="deck-toggle" aria-expanded="false" aria-controls="deck-menu">
        <span class="deck-toggle-name"></span>
        <span class="deck-toggle-caret" aria-hidden="true">▾</span>
      </button>
      <div class="deck-menu hidden" id="deck-menu" role="listbox" aria-label="Choose a deck"></div>
    </div>
  </section>

  <section class="panel" aria-label="Draw">
    <div class="row" id="draw-row">
      <button type="button" class="gold" id="btn-draw">Draw today's cards</button>
      <button type="button" class="ghost hidden" id="btn-redraw">Shuffle &amp; redraw</button>
    </div>
    <div class="spread hidden" id="spread"></div>
    <div class="row hidden" id="interpret-row"></div>
    <p class="form-error" id="tarot-error" role="alert"></p>
  </section>

  <section class="panel hidden" id="tarot-reading" aria-label="Interpretation">
    <h2>Reading <span id="tarot-badge"></span></h2>
    <p class="model-note" id="tarot-model"></p>
    <div class="reading" id="tarot-text"></div>
  </section>

  <section class="panel hidden" id="tarot-history" aria-labelledby="h-hist">
    <h2 id="h-hist">Past draws</h2>
    <ul id="history-list" class="diary-list"></ul>
  </section>
  `;

  const btnDraw = root.querySelector<HTMLButtonElement>("#btn-draw")!;
  const btnRedraw = root.querySelector<HTMLButtonElement>("#btn-redraw")!;
  const spread = root.querySelector("#spread")!;
  const interpretRow = root.querySelector("#interpret-row")!;
  const errBox = root.querySelector("#tarot-error")!;
  const readingPanel = root.querySelector("#tarot-reading")!;
  const tarotBadge = root.querySelector("#tarot-badge")!;
  const tarotModel = root.querySelector("#tarot-model")!;
  const tarotText = root.querySelector("#tarot-text")!;
  const historyPanel = root.querySelector("#tarot-history")!;
  const historyList = root.querySelector("#history-list")!;

  let cards: Card[] = [];
  let busy = false;
  let deck: DeckId = getDeck();
  const revealed = new Set<number>();

  const deckToggle = root.querySelector<HTMLButtonElement>("#deck-toggle")!;
  const deckMenu = root.querySelector<HTMLElement>("#deck-menu")!;

  function setDeckMenuOpen(open: boolean): void {
    deckMenu.classList.toggle("hidden", !open);
    deckToggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function renderDeckPicker(): void {
    deckToggle.querySelector(".deck-toggle-name")!.textContent =
      DECKS.find((d) => d.id === deck)?.name ?? "Choose a deck";
    deckMenu.replaceChildren();
    for (const d of DECKS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "deck-card" + (deck === d.id ? " current" : "");
      btn.disabled = !d.selectable;
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", deck === d.id ? "true" : "false");
      btn.innerHTML = `<span class="deck-name"></span><span class="deck-blurb"></span>`;
      btn.querySelector(".deck-name")!.textContent = d.name;
      btn.querySelector(".deck-blurb")!.textContent = d.blurb;
      if (d.selectable) {
        btn.addEventListener("click", () => {
          deck = d.id;
          setDeck(deck);
          renderDeckPicker();
          setDeckMenuOpen(false);
          if (cards.length > 0) renderSpread();
        });
      }
      deckMenu.append(btn);
    }
    // The custom card-back option joins this pop-up list as another
    // entry when it is built (not in this run).
  }

  deckToggle.addEventListener("click", () => {
    setDeckMenuOpen(deckMenu.classList.contains("hidden"));
  });
  deckMenu.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setDeckMenuOpen(false);
  });
  document.addEventListener("click", (e) => {
    if (!(e.target as Element).closest?.(".deck-toggle,.deck-menu")) {
      setDeckMenuOpen(false);
    }
  });

  function renderSpread(): void {
    spread.replaceChildren();
    cards.forEach((card, i) => {
      const slot = document.createElement("div");
      slot.className = "card-slot";
      const label = document.createElement("p");
      label.className = "card-pos";
      label.textContent = SPREAD_POSITIONS[i];
      const flip = document.createElement("button");
      flip.type = "button";
      flip.className = "card-flip" + (revealed.has(i) ? " revealed" : "");
      flip.setAttribute(
        "aria-label",
        revealed.has(i)
          ? `Enlarge ${SPREAD_POSITIONS[i]} card: ${card.name}`
          : `Reveal ${SPREAD_POSITIONS[i]} card`,
      );
      const inner = document.createElement("div");
      inner.className = "card-inner";
      const backImg = document.createElement("img");
      backImg.className = "card-face card-back-img";
      backImg.src = backArt(deck);
      // Shared resolution: a saved custom back swaps in when active
      // (local read, no network); the deck back stands otherwise and
      // this line can never break the spread.
      void backSrc(deck).then((src) => {
        backImg.src = src;
      });
      backImg.alt = "";
      const front = document.createElement("img");
      front.className =
        "card-face card-front-img" + (card.reversed ? " reversed" : "");
      front.src = resolveArt(card, deck);
      front.alt = card.name;
      // The name stays on the card art; the caption carries the
      // one-line meaning instead of repeating it.
      const meaning = document.createElement("p");
      meaning.className = "card-meaning" + (revealed.has(i) ? "" : " hidden");
      meaning.textContent = tarotMeaning(card);
      // Reversed cards get a visible tag; upright cards get none.
      const tag = document.createElement("p");
      tag.className = "reversed-tag" + (revealed.has(i) ? "" : " hidden");
      tag.textContent = "Reversed";
      inner.append(backImg, front);
      flip.append(inner);
      flip.addEventListener("click", () => {
        // Tapping an already-flipped card enlarges it again.
        if (revealed.has(i)) {
          showCardFocus(card);
          return;
        }
        revealed.add(i);
        flip.classList.add("revealed");
        flip.setAttribute(
          "aria-label",
          `Enlarge ${SPREAD_POSITIONS[i]} card: ${card.name}`,
        );
        meaning.classList.remove("hidden");
        tag.classList.remove("hidden");
        showCardFocus(card);
        if (revealed.size === cards.length) {
          // Fresh prefs at decision time: cloud on → the reading
          // writes itself; cloud off → a link to Settings.
          void getPrefs().then((prefs) => {
            if (!root.isConnected) return;
            if (prefs.localOnly) {
              interpretRow.innerHTML =
                `<a class="ghost-link" href="#/settings">Turn on cloud mode for readings</a>`;
              interpretRow.classList.remove("hidden");
            } else {
              void interpret();
            }
          });
        }
      });
      slot.append(label, flip, meaning);
      if (card.reversed) slot.append(tag);
      spread.append(slot);
    });
    spread.classList.remove("hidden");
  }

  // Big-flip reveal: the card shows large for a few seconds, then
  // the overlay lifts and the small revealed card sits in the spread.
  // Works on all sizes, including for reduced-motion users — the CSS
  // kills the zoom animation there, never the enlargement itself.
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

  function deal(drawn: Card[]): void {
    cards = drawn;
    revealed.clear();
    readingPanel.classList.add("hidden");
    tarotText.textContent = "";
    interpretRow.classList.add("hidden");
    btnDraw.classList.add("hidden");
    btnRedraw.classList.remove("hidden");
    errBox.textContent = "";
    renderSpread();
    // Fan-in on every deal; the keyframes use the clockwork ease
    // token and switch off under prefers-reduced-motion.
    spread.classList.add("dealing");
    window.setTimeout(() => spread.classList.remove("dealing"), 900);
  }

  renderDeckPicker();

  btnDraw.addEventListener("click", () => {
    deal(drawCards(`${getDeviceId()}:${todayISO()}`, 3));
  });

  btnRedraw.addEventListener("click", () => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced || spread.classList.contains("hidden")) {
      deal(drawRandom(3));
      return;
    }
    // Shuffle motion on the face-down spread, then the fresh deal.
    spread.classList.add("shuffling");
    window.setTimeout(() => {
      spread.classList.remove("shuffling");
      deal(drawRandom(3));
    }, 480);
  });

  async function interpret(): Promise<void> {
    if (busy || cards.length !== 3) return;
    if (!isFirebaseConfigured()) {
      errBox.textContent = "Link Firebase to enable readings (see Settings).";
      return;
    }
    busy = true;
    errBox.textContent = "";
    tarotText.textContent = "Reading the cards…";
    readingPanel.classList.remove("hidden");
    try {
      await assertCloudAllowed();
      const [summary, birth, prefs] = await Promise.all([
        getSummary(),
        getBirthData(),
        getPrefs(),
      ]);
      const approved =
        summary?.status === "approved" ? summary.text : null;
      const input = buildTarotInput(approved, cards, voiceFor(prefs.roast));
      const reading = await cloudGenerate(input, {
        birth,
        screen: approved ?? "",
      });
      tarotBadge.innerHTML = `<span class="badge badge--in-cloud sm">IN_CLOUD</span>`;
      tarotModel.textContent = reading.model;
      tarotText.textContent = cleanGeneratedText(reading.text);
      await saveReading({
        type: "tarot",
        title: `Tarot ${todayISO()}: ${cards.map((c) => cardDisplayName(c)).join(" · ")}`,
        text: reading.text,
        model: reading.model,
        inferenceSource: reading.inferenceSource,
        meta: {
          cards: tarotCardsMeta(cards),
          date: todayISO(),
        },
      });
      void listReadings("tarot").then(renderHistory);
    } catch (err) {
      tarotText.textContent = "";
      errBox.textContent =
        friendlyCloudError(err);
    } finally {
      busy = false;
    }
  }

  function renderHistory(items: Reading[]): void {
    historyList.replaceChildren();
    if (items.length === 0) return;
    historyPanel.classList.remove("hidden");
    for (const r of items) {
      const li = document.createElement("li");
      li.className = "diary-item";
      const head = document.createElement("button");
      head.type = "button";
      head.className = "diary-head";
      head.textContent = r.title;
      const body = document.createElement("div");
      body.className = "diary-body";
      body.hidden = true;
      const full = document.createElement("p");
      full.textContent = cleanGeneratedText(r.text);
      body.append(full);
      head.addEventListener("click", () => {
        body.hidden = !body.hidden;
      });
      li.append(head, body);
      historyList.append(li);
    }
  }

  if (isFirebaseConfigured()) {
    void listReadings("tarot")
      .then(renderHistory)
      .catch(() => {
        // History unavailable — the draw still works.
      });
  }
}
