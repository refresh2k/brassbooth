/**
 * No-crop card frames: a frame shows its art complete if and only if
 * the frame's aspect-ratio equals the DISPLAYED image's aspect. The
 * stylesheets declare the exact ratio per deck and face (see the
 * `#view[data-deck=...]` rules in `style.css`), which covers every
 * served file but two odd-sized brassworks fronts; this helper closes
 * the gap by syncing the frame to the image's own natural size, and
 * also covers the user-generated custom back, whose exact aspect is
 * only known at runtime (~5:8 per the generation prompt).
 *
 * Call it with the frame and the SHOWN face: the back while
 * face-down (again after the async custom-back swap), the front on
 * reveal. It applies immediately when the image already decoded and
 * re-applies on every load, so cached, slow, and swapped-in images
 * all end exact. Never throws; a missing size simply keeps the
 * declared CSS ratio. Idempotent — repeat calls just re-apply.
 */
export function fitFrameToImage(
  frame: HTMLElement,
  img: HTMLImageElement,
): void {
  const apply = (): void => {
    if (!img.isConnected || !frame.isConnected) return;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (w > 0 && h > 0) {
      frame.style.aspectRatio = `${w} / ${h}`;
    }
  };
  img.addEventListener("load", apply);
  apply();
}
