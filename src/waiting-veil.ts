/**
 * Waiting veil: screen action for the waits we cannot fix — the
 * Oracle generating an answer, the palm photo under review. A
 * full-screen lightning flash with mist flowing over it, plus a
 * short status caption, shown while the work runs and removed the
 * moment content lands (or fails). Pointer-transparent, so it never
 * blocks input; `role="status"` so the caption still announces.
 *
 * Fixed positioning makes it cover the screen no matter which view
 * hosts it; mounting it inside the view root means leaving the tab
 * takes it away with no extra cleanup. The hide closure is
 * idempotent — every wait hides its own veil exactly once.
 */

function escapeVeilLabel(label: string): string {
  return label
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Inner markup for the veil; the label is HTML-escaped. Pure. */
export function veilMarkup(label: string): string {
  return (
    `<div class="waiting-veil-flash" aria-hidden="true"></div>` +
    `<div class="waiting-veil-mist" aria-hidden="true"></div>` +
    `<div class="waiting-veil-mist m2" aria-hidden="true"></div>` +
    `<p class="waiting-veil-caption">${escapeVeilLabel(label)}</p>`
  );
}

/**
 * Show the veil over `host` with `label` as its status caption.
 * Returns the hide function; safe to call more than once.
 */
export function showWaitingVeil(
  host: HTMLElement,
  label: string,
): () => void {
  const veil = document.createElement("div");
  veil.className = "waiting-veil";
  veil.setAttribute("role", "status");
  veil.innerHTML = veilMarkup(label);
  host.append(veil);
  let hidden = false;
  return () => {
    if (hidden) return;
    hidden = true;
    veil.remove();
  };
}
