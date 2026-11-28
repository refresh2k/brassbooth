/**
 * Step 4 Tarot screen: seeded 3-card draw (past/present/future),
 * tap-to-reveal, one cloud interpretation (per-card + overall),
 * read aloud by the Brassmaster.
 */
import {
  buildTarotInput,
  cardDisplayName,
  drawCards,
  drawRandom,
  SPREAD_POSITIONS,
  type Card,
} from "./deck";

// Re-exported so existing importers keep working; the builder lives
// in deck.ts so the entry warm-up shares it with no import cycle.
export { buildTarotInput };
import { tarotMeaning } from "./data/tarot-meanings";
import { assertCloudAllowed, cloudGenerate, friendlyCloudError } from "./cloud";
import { cleanGeneratedText } from "./clean-text";
import { backSrc } from "./card-back";
import { fitFrameToImage } from "./card-fit";
import { backArt, getDeck, resolveArt, type DeckId } from "./decks";
import { awaitTarotWarmup } from "./entry-warmup";
import { isFirebaseConfigured } from "./firebase";
import { getDeviceId, saveReading, tarotCardsMeta } from "./readings";
import { getBirthData, getPrefs, getSummary } from "./store";
import { mountTtsControl } from "./tts-control";
import { showWaitingVeil } from "./waiting-veil";
import {
  cardsFromState,
  getTarotState,
  saveTarotState,
  todayISO,
} from "./tarot-state";
import { voiceFor } from "./voice";

export function mountTarotView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Past · Present · Future</p>
    <h1>Tarot</h1>
    <p class="lede">A daily draw from the 78. Tap each card to
    reveal it — once all three are up, your reading appears.</p>
  </header>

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
    <div class="reading" id="tarot-text"></div>
    <div id="tts-slot"></div>
  </section>
  `;

  const btnDraw = root.querySelector<HTMLButtonElement>("#btn-draw")!;
  const btnRedraw = root.querySelector<HTMLButtonElement>("#btn-redraw")!;
  const spread = root.querySelector("#spread")!;
  const interpretRow = root.querySelector("#interpret-row")!;
  const errBox = root.querySelector("#tarot-error")!;
  const readingPanel = root.querySelector("#tarot-reading")!;
  const tarotBadge = root.querySelector("#tarot-badge")!;
  const tarotText = root.querySelector("#tarot-text")!;
  let lastReading = "";
  const tts = mountTtsControl(root.querySelector("#tts-slot")!, {
    getText: () => lastReading,
  });

  // Mount-time speech waits out departed views' teardown: every TTS
  // control stops the shared audio element when its view unmounts (a
  // 500 ms tick), so a reading that speaks in the first beat after a
  // route change would be cut off. Readings that finish generating
  // later speak at once.
  function speakAfterSettle(text: string): void {
    window.setTimeout(() => {
      if (!root.isConnected) return;
      void tts.speak(text);
    }, 650);
  }

  // Restore: when today's spread was already dealt, it comes back
  // exactly as left — same cards, same face-up positions, same
  // reading, same deck — with no DRAW press, no re-flip, no
  // regeneration. The restored spread keeps the deck it was drawn
  // with; the stored Settings preference is left alone, so the
  // next fresh draw uses the deck chosen in Settings.
  const stored = getTarotState(todayISO());
  const restoredCards = stored ? cardsFromState(stored) : null;
  const restoring = stored !== null && restoredCards !== null;
  let cards: Card[] = restoredCards ?? [];
  let busy = false;
  let deck: DeckId =
    stored && restoredCards ? stored.deck : getDeck();
  const revealed = new Set<number>(
    stored && restoredCards ? stored.revealed : [],
  );
  let storedReading: { text: string; model: string } | null =
    stored && restoredCards ? stored.reading : null;
  // No-crop frames: the stylesheet's per-deck aspects key off this.
  root.dataset.deck = deck;

  // Snapshot the dealt spread so a remount restores it exactly;
  // a no-op until a spread is on the table.
  function persistSpread(): void {
    if (cards.length !== 3) return;
    saveTarotState({
      date: todayISO(),
      deck,
      cards: cards.map((c) => ({ id: c.id, reversed: c.reversed })),
      revealed: [...revealed].sort(),
      reading: storedReading ? { ...storedReading } : null,
    });
  }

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
      // this line can never break the spread. A swapped-in custom
      // back also marks the face (contain treatment) and re-syncs
      // the frame to the generated image's exact aspect.
      void backSrc(deck).then((src) => {
        backImg.src = src;
        backImg.classList.toggle("custom-back", src !== backArt(deck));
        fitFrameToImage(inner, backImg);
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
      // Face-down frame follows the back's exact aspect (a no-op
      // once the declared deck ratio already matches).
      fitFrameToImage(inner, backImg);
      flip.append(inner);
      flip.addEventListener("click", () => {
        // Tapping an already-flipped card enlarges it again.
        if (revealed.has(i)) {
          showCardFocus(card);
          return;
        }
        revealed.add(i);
        persistSpread();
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
        if (revealed.size === cards.length) {
          // Fresh prefs at decision time: cloud on → the reading
          // writes itself; cloud off → a link to Settings.
          void getPrefs().then((prefs) => {
            if (!root.isConnected) return;
            if (prefs.localOnly) {
              interpretRow.innerHTML =
                `<a class="ghost-link" href="#/settings">Turn on readings in Settings</a>`;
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
    // Every fresh deal (DRAW and SHUFFLE & REDRAW alike) uses the
    // deck chosen in Settings, read fresh here so a mid-day switch
    // applies to the next deal without a remount.
    deck = getDeck();
    root.dataset.deck = deck;
    cards = drawn;
    revealed.clear();
    storedReading = null;
    readingPanel.classList.add("hidden");
    tarotText.textContent = "";
    interpretRow.classList.add("hidden");
    btnDraw.classList.add("hidden");
    btnRedraw.classList.remove("hidden");
    errBox.textContent = "";
    renderSpread();
    // Both DRAW and SHUFFLE & REDRAW land here, so the stored
    // state is always replaced by the fresh spread.
    persistSpread();
    // Fan-in on every deal; the keyframes use the clockwork ease
    // token and switch off under prefers-reduced-motion.
    spread.classList.add("dealing");
    window.setTimeout(() => spread.classList.remove("dealing"), 900);
  }

  btnDraw.addEventListener("click", () => {
    deal(drawCards(`${getDeviceId()}:${todayISO()}`, 3));
  });

  btnRedraw.addEventListener("click", () => {
    if (spread.classList.contains("hidden")) {
      deal(drawRandom(3));
      return;
    }
    // Shuffle motion on the spread, then the fresh deal.
    spread.classList.remove("shuffling");
    void (spread as HTMLElement).offsetWidth;
    spread.classList.add("shuffling");
    window.setTimeout(() => {
      spread.classList.remove("shuffling");
      deal(drawRandom(3));
    }, 520);
  });

  async function interpret(): Promise<void> {
    if (busy || cards.length !== 3) return;
    if (!isFirebaseConfigured()) {
      errBox.textContent = "Readings aren't available right now — check Settings.";
      return;
    }
    busy = true;
    errBox.textContent = "";
    tarotText.textContent = "Reading the cards…";
    readingPanel.classList.remove("hidden");
    // The generation wait no code can shorten: lightning and mist
    // over the whole screen until the reading lands (or fails).
    const hideVeil = showWaitingVeil(root, "Reading the cards…");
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
      tarotText.textContent = cleanGeneratedText(reading.text);
      // The reading is here: the veil lifts as it shows.
      hideVeil();
      // The Brassmaster reads the fresh fortune aloud —
      // fire-and-forget: TTS failures never touch the text above.
      lastReading = cleanGeneratedText(reading.text);
      tts.speak(lastReading);
      // The displayed text is what restores — never regenerated.
      storedReading = {
        text: cleanGeneratedText(reading.text),
        model: "cloud",
      };
      persistSpread();
      await saveReading({
        type: "tarot",
        title: `Tarot ${todayISO()}: ${cards.map((c) => cardDisplayName(c)).join(" · ")}`,
        text: reading.text,
        model: "cloud",
        inferenceSource: reading.inferenceSource,
        meta: {
          cards: tarotCardsMeta(cards),
          date: todayISO(),
        },
      });
    } catch (err) {
      // The failure shows INSIDE the reading panel, which stays on
      // the page — both for a fresh draw and for a restored spread
      // whose generation is retried on remount.
      tarotText.textContent = friendlyCloudError(err);
      errBox.textContent = "";
    } finally {
      // Failures lift their veil here; the landing hide above
      // already ran for the success path.
      hideVeil();
      busy = false;
    }
  }

  // Restored mount: the spread returns as left. A stored reading
  // renders with no regeneration — no cloud call, no Nano call. But
  // a fully revealed spread whose reading is null (generation failed
  // on the earlier visit, or the entry warm-up is still writing it)
  // rejoins the fresh-draw flow from that point: a warmed reading is
  // picked up silently first — no loading line, no second cloud
  // call — and otherwise the reading panel renders and generation
  // is attempted automatically, once per mount. A partially revealed
  // spread waits for its last reveal, exactly like a fresh draw.
  let restoreFired = false;
  if (restoring) {
    btnDraw.classList.add("hidden");
    btnRedraw.classList.remove("hidden");
    errBox.textContent = "";
    renderSpread();
    if (storedReading) {
      tarotBadge.innerHTML = `<span class="badge badge--in-cloud sm">IN_CLOUD</span>`;
      tarotText.textContent = storedReading.text;
      readingPanel.classList.remove("hidden");
      lastReading = storedReading.text;
      speakAfterSettle(lastReading);
    } else if (revealed.size === cards.length && cards.length === 3) {
      void getPrefs().then((prefs) => {
        if (!root.isConnected) return;
        if (prefs.localOnly) {
          interpretRow.innerHTML =
            `<a class="ghost-link" href="#/settings">Turn on readings in Settings</a>`;
          interpretRow.classList.remove("hidden");
        } else if (!restoreFired) {
          // Once per mount: the flag plus interpret()'s busy guard
          // keep re-renders from double-firing the retry.
          restoreFired = true;
          // The entry warm-up may still be writing this reading:
          // pick it up silently when it lands instead of flashing
          // the loading line and firing a second cloud call. A
          // spread the warm-up never touched (or failed on) falls
          // through to the same interpret() a fresh draw uses.
          void (async () => {
            const warmed = await awaitTarotWarmup();
            if (!root.isConnected) return;
            const sameDeal =
              warmed !== null &&
              warmed.cards.length === cards.length &&
              warmed.cards.every(
                (c, j) =>
                  c.id === cards[j].id && c.reversed === cards[j].reversed,
              );
            if (warmed && sameDeal && warmed.reading) {
              storedReading = { ...warmed.reading };
              tarotBadge.innerHTML = `<span class="badge badge--in-cloud sm">IN_CLOUD</span>`;
              tarotText.textContent = warmed.reading.text;
              readingPanel.classList.remove("hidden");
              lastReading = warmed.reading.text;
              speakAfterSettle(lastReading);
              return;
            }
            // Same deal, still no reading: retry like a fresh draw.
            // A shuffled-away deal belongs to the fresh-draw flow.
            if (sameDeal && revealed.size === cards.length) void interpret();
          })();
        }
      });
    }
  }
}
