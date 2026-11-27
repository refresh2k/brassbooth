/**
 * Step 5 palm reading: a palm photo goes to Nano as text-plus-one-image
 * input, strictly on-device. The photo lives in memory only — it is
 * never stored and never leaves the phone. Without Nano on the device,
 * the screen says so honestly instead of falling back.
 */
import { askNanoStrictParts, isDeviceUnavailable } from "./nano-chat";
import { getPrefs } from "./store";
import { voiceFor } from "./voice";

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
    never stored or sent anywhere.</p>
  </header>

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
    <div class="reading" id="palm-text"></div>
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
  const text = root.querySelector("#palm-text")!;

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
    errBox.textContent = "";
    text.textContent = "Reading the lines…";
    result.classList.remove("hidden");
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
        text.textContent = reply.text;
      })
      .catch((err: unknown) => {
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
