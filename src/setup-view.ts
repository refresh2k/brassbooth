/**
 * How readings work: the plain explanation for this site. Readings
 * are written by the Booth's own model, reached through this site -
 * there is nothing to download, no browser setup, and no account.
 * Birth data stays on the visitor's device; only a summary the
 * visitor reviews and approves is sent to the model.
 */
import type { NanoReport } from "./nano";

/** Plain-language status lines (kept for callers that probe first). */
export function setupStatusCopy(report: NanoReport): {
  badge: string;
  badgeClass: string;
  note: string;
} {
  void report;
  return {
    badge: "Through this site",
    badgeClass: "badge badge--in-cloud-fallback",
    note: "Readings are written by the Booth's own model, reached through this site. There is nothing to download and no account to make. Your birth data stays on this device.",
  };
}

export function mountSetupView(
  root: HTMLElement,
  opts: { onBack?: () => void } = {},
): void {
  root.innerHTML = `
  ${opts.onBack ? `<div class="row split"><button type="button" class="ghost" id="btn-back">← Back to start</button></div>` : ""}
  <header class="masthead slim">
    <p class="eyebrow">How it works</p>
    <h1>How readings work</h1>
    <p class="lede">Readings are written by the Booth's own model,
    reached through this site. There is nothing to set up.</p>
    <div class="badges">
      <span id="setup-badge" class="badge badge--in-cloud-fallback">Through this site</span>
    </div>
  </header>

  <section class="panel" aria-labelledby="h-status">
    <h2 id="h-status">The short version</h2>
    <p id="setup-note">Readings are written by the Booth's own model,
    reached through this site. There is nothing to download and no
    account to make. Your birth data stays on this device.</p>
  </section>

  <section class="panel" aria-labelledby="h-what">
    <h2 id="h-what">What this is</h2>
    <p>When you ask for a reading, this site asks the Booth's own
    model to write it and shows you the words it sends back. The
    model is reached through this site - it is not a model you
    download, and it does not need a browser setting or an account.</p>
  </section>

  <section class="panel" aria-labelledby="h-booth">
    <h2 id="h-booth">What stays on your device</h2>
    <p>Your birth date, time, and place, your interview answers, and
    your diary are stored on this device only. They are not sent to
    the model and there is no account they could be tied to.</p>
  </section>

  <section class="panel" aria-labelledby="h-sent">
    <h2 id="h-sent">What is sent</h2>
    <p>Only the short summary you review and approve on the Summary
    page is sent to the model, so it has something to write your
    reading from. The reading comes back as text and is kept on this
    device.</p>
  </section>

  <section class="panel" aria-labelledby="h-wait">
    <h2 id="h-wait">How long it takes</h2>
    <p>A reading can take a minute or so - the model writes it when
    you ask. If the model is asleep, the Booth says so plainly and
    you can try again later. A reading is never made up to fill the
    gap.</p>
  </section>

  <footer>The Brass Booth</footer>
  `;

  if (opts.onBack) {
    root.querySelector("#btn-back")!.addEventListener("click", () => opts.onBack!());
  }
}
