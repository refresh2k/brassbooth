/**
 * Step 5 palm reading: a palm photo goes to Nano as text-plus-one-image
 * input, strictly on-device. The photo lives in memory only — it is
 * never stored and never leaves the phone. Without Nano on the device,
 * the screen says so honestly instead of falling back.
 *
 * The Brassmaster card is the page image; when the reading comes in,
 * the animated frame trades places under it and he speaks the
 * fortune aloud through the shared voice path, exactly like the
 * Oracle tab's Brassmaster. The photo review no code can shorten
 * plays lightning and mist over the whole screen.
 */
import { showStageAnimated, showStageStill } from "./brassmaster-stage";
import { cleanGeneratedText } from "./clean-text";
import { askNanoStrictParts, isDeviceUnavailable } from "./nano-chat";
import {
  mountSpeechHighlight,
  renderSpokenSentences,
  sentenceWeights,
} from "./speech-highlight";
import { getPrefs } from "./store";
import { mountTtsControl } from "./tts-control";
import { isSpeaking, speechProgress } from "./tts";
import { voiceFor } from "./voice";
import { showWaitingVeil } from "./waiting-veil";

const MAX_EDGE = 640;

function downscale(file: File): Promise<{ mimeType: string; data: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        resolve({ mimeType: "image/jpeg", data: dataUrl.split(",")[1] });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error("Could not read that photo."));
    img.src = url;
  });
}

export function mountPalmView(root: HTMLElement): void {
  root.innerHTML = `
  <header class="masthead slim">
    <p class="eyebrow">Private · photo never leaves</p>
    <h1>Palm</h1>
    <p class="lede">Show the Brassmaster your palm. Your photo is
    never stored or sent anywhere — and he reads your fortune aloud.</p>
  </header>

  <section class="panel palm-stage-panel" aria-label="The Brassmaster">
    <div class="palm-stage" id="palm-stage">
      <img class="brassmaster-still" src="/assets/palm-brassmaster-card.jpg" alt="The Brassmaster" />
      <img class="brassmaster-live hidden" src="/assets/brassmaster-animated.gif" alt="" aria-hidden="true" />
      <div class="brass-placeholder hidden">The Brassmaster</div>
    </div>
  </section>

  <section class="panel" aria-label="Palm photo">
    <label class="file-pick" id="palm-pick"><span id="palm-file-text">Pick a photo</span>
      <input id="palm-file" type="file" accept="image/*" capture="environment" />
    </label>
    <img id="palm-preview" class="palm-preview hidden" alt="Your palm photo preview" />
    <div class="row">
      <button type="button" class="gold" id="btn-read" disabled>Read my palm</button>
    </div>
    <p class="form-error" id="palm-error" role="alert"></p>
  </section>

  <section class="panel hidden" id="palm-result" aria-label="Palm fortune">
    <h2>Fortune <span class="badge badge--on-device sm">ON_DEVICE</span></h2>
    <div class="reading brassmaster-speech" id="palm-text"></div>
    <div id="palm-tts-slot"></div>
  </section>
  `;

  const fileInput = root.querySelector<HTMLInputElement>("#palm-file")!;
  const fileText = root.querySelector("#palm-file-text")!;
  const coarse = window.matchMedia("(pointer: coarse)");
  let picked = false;
  function refreshLabel(): void {
    fileText.textContent = picked
      ? (coarse.matches ? "Retake picture" : "Pick a different photo")
      : (coarse.matches ? "Take a picture" : "Pick a photo");
  }
  coarse.addEventListener("change", refreshLabel);
  refreshLabel();
  const preview = root.querySelector<HTMLImageElement>("#palm-preview")!;
  const btnRead = root.querySelector<HTMLButtonElement>("#btn-read")!;
  const errBox = root.querySelector("#palm-error")!;
  const result = root.querySelector("#palm-result")!;
  const text = root.querySelector<HTMLElement>("#palm-text")!;

  // Voice staging, same as the Oracle tab's Brassmaster: the card
  // shows while idle, while the photo is reviewed, and after speech
  // ends; the animated frame swaps in only while the voice plays.
  let lastAnswer = "";
  let highlightWeights: number[] = [];
  const tts = mountTtsControl(root.querySelector("#palm-tts-slot")!, {
    getText: () => lastAnswer,
  });
  // Sentence glow: while the Brassmaster speaks the fortune, the
  // sentence he is saying lights up in the reading.
  mountSpeechHighlight(
    text,
    () => [...text.querySelectorAll(".s")],
    () => highlightWeights,
    speechProgress,
  );
  const stage = root.querySelector("#palm-stage");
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

  // Either image failing to load removes itself; when both are
  // gone the placeholder treatment shows instead — never a
  // broken-image icon.
  const maybePlaceholder = (): void => {
    if (!stillImg?.isConnected && !liveImg?.isConnected) {
      stage
        ?.querySelector(".brass-placeholder")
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
  // The stage follows live speech, whatever started it — the reading
  // auto-speak, an unmute replay, or the Listen tap. Speech swaps in
  // the animated frame at once; the way back to the card needs two
  // consecutive quiet reads so a slow start never flickers. The swap
  // is speaking-state feedback, so it tracks speech even when the OS
  // prefers reduced motion. The tick retires itself when the view
  // unmounts, like the control.
  let quietReads = 2;
  const stageTimer = window.setInterval(() => {
    if (!stage?.isConnected) {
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

  let photo: { mimeType: string; data: string } | null = null;
  let busy = false;

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    errBox.textContent = "";
    void downscale(file)
      .then((p) => {
        photo = p;
        preview.src = `data:${p.mimeType};base64,${p.data}`;
        preview.classList.remove("hidden");
        btnRead.disabled = false;
        picked = true;
        refreshLabel();
      })
      .catch((err: unknown) => {
        errBox.textContent =
          err instanceof Error ? err.message : String(err);
      });
  });

  btnRead.addEventListener("click", () => {
    if (busy || !photo) return;
    const shot = photo;
    busy = true;
    btnRead.disabled = true;
    // A new reading silences the Brassmaster mid-sentence and parks
    // the stage back on the card.
    tts.stop();
    showStill();
    highlightWeights = [];
    errBox.textContent = "";
    text.textContent = "Reading the lines…";
    result.classList.remove("hidden");
    // The photo review no code can shorten: lightning and mist over
    // the whole screen until the fortune lands (or fails). The hide
    // call is idempotent, so landing and failure paths share it.
    const hideVeil = showWaitingVeil(root, "Studying your palm…");
    void getPrefs()
      .then((prefs) =>
        askNanoStrictParts([
          {
            type: "inlineData" as const,
            inlineData: { mimeType: shot.mimeType, data: shot.data },
          },
          voiceFor(prefs.roast) +
            "Read this palm photo in 3 short sentences: " +
            "one on love, one on work, one playful warning.",
        ]),
      )
      .then((reply) => {
        // Leaving for another tab retires this run: a late fortune
        // must neither paint nor speak on a departed plate.
        if (!text.isConnected) return;
        // The fortune is here: the veil lifts before it shows.
        hideVeil();
        const answer = cleanGeneratedText(reply.text);
        lastAnswer = answer;
        const sentences = renderSpokenSentences(text, answer);
        highlightWeights = sentenceWeights(sentences);
        // The Brassmaster reads the fortune aloud through the shared
        // voice path (mute pref respected inside). Fire-and-forget:
        // speech never blocks or delays the shown text. Once
        // playback actually starts the animated frame swaps in at
        // once; the stage poller above then keeps it there until the
        // voice ends.
        tts
          .speak(answer)
          .then((speakResult) => {
            if (speakResult === "spoken") {
              showAnimated();
            }
          });
      })
      .catch((err: unknown) => {
        hideVeil();
        text.textContent = "";
        if (isDeviceUnavailable(err)) {
          errBox.textContent =
            "Palm reading isn't available on this phone right now — please try again later. Your photo was never sent anywhere.";
        } else {
          console.warn("[brass-booth] palm reading failed:", err);
          errBox.textContent = "Reading failed — please try again.";
        }
      })
      .finally(() => {
        busy = false;
        btnRead.disabled = false;
      });
  });
}
