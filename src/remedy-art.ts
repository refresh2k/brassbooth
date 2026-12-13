/**
 * Remedy specimen art: transparent-background PNGs generated once
 * with the quota image model (see scripts/generate-remedy-images.mjs)
 * and served from `public/assets/remedies/<remedyId>.png`.
 *
 * Every image is optional: a missing or failed file removes its own
 * <img> element, so the UI falls back to exactly the pre-image
 * layout — never a broken-image icon.
 */

/** Public URL of one remedy's specimen portrait. Pure. */
export function remedyImgSrc(id: string): string {
  return `/booth/assets/remedies/${id}.png`;
}

/**
 * An <img> for one remedy that self-removes when the file is
 * missing or fails to load (listener attached before `src`, so
 * even a cached error cannot leave a broken icon behind).
 */
export function remedyImg(
  id: string,
  alt: string,
  className: string,
): HTMLImageElement {
  const img = document.createElement("img");
  img.className = className;
  img.alt = alt;
  img.loading = "lazy";
  img.decoding = "async";
  img.addEventListener("error", () => img.remove());
  img.src = remedyImgSrc(id);
  return img;
}
