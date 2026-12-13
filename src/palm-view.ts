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
import { showStageStill } from "./brassmaster-stage";
import { cleanGeneratedText } from "./clean-text";
import { askNanoStrictParts, isDeviceUnavailable } from "./nano-chat";
import { getPrefs } from "./store";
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

  <section class="panel palm-top" aria-label="Palm photo">
    <div class="palm-layout">
      <div class="palm-controls">
        <label class="file-pick" id="palm-pick"><span id="palm-file-text">Pick a photo</span>
          <input id="palm-file" type="file" accept="image/*" capture="environment" />
        </label>
        <div class="row">
          <button type="button" class="gold" id="btn-read" disabled>Read my palm</button>
        </div>
        <p class="form-error" id="palm-error" role="alert"></p>
      </div>
      <div class="palm-stage" id="palm-stage">
        <img class="brassmaster-still" src="/booth/assets/palm-brassmaster-card.jpg" alt="The Brassmaster" />
        <img class="brassmaster-live hidden" src="/booth/assets/palm.gif" alt="" aria-hidden="true" />
        <div class="brass-placeholder hidden">The Brassmaster</div>
      </div>
    </div>
  </section>

  <section class="panel hidden" id="palm-result" aria-label="Palm fortune">
    <h2>Fortune <span class="badge badge--on-device sm">ON_DEVICE</span></h2>
    <div class="reading brassmaster-speech" id="palm-text"></div>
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
  const btnRead = root.querySelector<HTMLButtonElement>("#btn-read")!;
  const errBox = root.querySelector("#palm-error")!;
  const result = root.querySelector("#palm-result")!;
  const text = root.querySelector<HTMLElement>("#palm-text")!;

  const stage = root.querySelector("#palm-stage");
  const stillImg = root.querySelector<HTMLImageElement>(".brassmaster-still");
  const liveImg = root.querySelector<HTMLImageElement>(".brassmaster-live");

  // Thin wrappers over the shared stage helpers: same toggle, and
  // the stage-mount guard stays here in the view.
  function showStill(): void {
    if (!stage) return;
    showStageStill(stillImg, liveImg);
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

  let photo: { mimeType: string; data: string } | null = null;
  let busy = false;

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    errBox.textContent = "";
    void downscale(file)
      .then((p) => {
        // The picked photo stays in memory only: it never shows on
        // the page, is never stored, and never leaves the phone.
        photo = p;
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
    // A new reading parks the stage back on the card.
    showStill();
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
        text.textContent = answer;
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
