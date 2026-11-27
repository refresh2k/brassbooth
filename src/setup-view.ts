/**
 * Local-AI setup instructions: how to switch on Chrome's on-device
 * model (Gemini Nano) so readings stay on this device. Copy follows
 * the shared instructions draft — the same five Chrome steps as the
 * sibling apps, plus the Booth block (readings on-device from the
 * approved summary; strict mode needs Nano ready). The status panel
 * runs the app's own Nano probe so the visitor sees their own state.
 */
import { checkNanoAvailability, type NanoReport } from "./nano";

/** Plain-language status lines for the visitor's own probe result. */
export function setupStatusCopy(report: NanoReport): {
  badge: string;
  badgeClass: string;
  note: string;
} {
  if (report.status === "available") {
    return {
      badge: "On this device",
      badgeClass: "badge badge--on-device",
      note: "Local AI is switched on in this browser — your readings are created right here on your device.",
    };
  }
  if (report.status === "downloadable") {
    return {
      badge: "Downloading…",
      badgeClass: "badge badge--checking",
      note: "The on-device model is still downloading. Keep Chrome open a while, then press Check again below.",
    };
  }
  if (report.api === "none") {
    return {
      badge: "Using the cloud",
      badgeClass: "badge badge--in-cloud-fallback",
      note: "This browser doesn't carry the on-device model — use Chrome 139 or newer on a desktop or laptop and work through the steps below. The Booth still works: readings use the cloud instead, from your approved summary.",
    };
  }
  return {
    badge: "Using the cloud",
    badgeClass: "badge badge--in-cloud-fallback",
    note: "This computer can't run the on-device model (usually the graphics or memory bar). On a laptop, try plugging in — Chrome can switch the model off while Battery Saver is on. The Booth still works: readings use the cloud instead, from your approved summary.",
  };
}

export function mountSetupView(
  root: HTMLElement,
  opts: { onBack?: () => void } = {},
): void {
  root.innerHTML = `
  ${opts.onBack ? `<div class="row split"><button type="button" class="ghost" id="btn-back">← Back to start</button></div>` : ""}
  <header class="masthead slim">
    <p class="eyebrow">Private readings</p>
    <h1>Set up local AI</h1>
    <p class="lede">One switch in Chrome keeps your readings on this
    device. This page shows how.</p>
    <div class="badges">
      <span id="setup-badge" class="badge badge--checking">Checking…</span>
    </div>
  </header>

  <section class="panel" aria-labelledby="h-status">
    <h2 id="h-status">Your setup right now</h2>
    <p id="setup-note">Checking whether this device can create readings privately…</p>
    <div class="row">
      <button type="button" class="ghost" id="setup-recheck">Check again</button>
    </div>
  </section>

  <section class="panel" aria-labelledby="h-what">
    <h2 id="h-what">What this is</h2>
    <p>The Brass Booth can do its AI work right on your device, inside
    Chrome, using a small built-in model called Gemini Nano. Nothing
    you type or photograph has to leave the device for that work. But
    Chrome doesn't ship the model ready to go — you have to switch it
    on once, and this page shows how.</p>
  </section>

  <section class="panel" aria-labelledby="h-booth">
    <h2 id="h-booth">What local AI does in the Booth</h2>
    <p>Your readings are done on your device with Gemini Nano. Your
    birth data, chart, and diary stay on your device — only a short
    summary you approve ever goes to the cloud for a reading. If Nano
    isn't set up, readings use the cloud instead (from your approved
    summary). If you switch on strict on-device mode in Settings,
    readings won't run at all until Nano is ready — that's the point
    of the mode.</p>
  </section>

  <section class="panel" aria-labelledby="h-need">
    <h2 id="h-need">What you need</h2>
    <p>Chrome on a desktop or laptop (Windows, Mac, Linux, or
    Chromebook), version 139 or newer. Local AI doesn't run in Chrome
    on a phone or tablet. Your computer needs a decent graphics card
    (more than 4 GB of video memory) or 16 GB of memory.</p>
  </section>

  <section class="panel" aria-labelledby="h-steps">
    <h2 id="h-steps">Steps</h2>
    <ol class="setup-steps">
      <li>Open Chrome and go to
        <code class="inline">chrome://flags/#prompt-api-for-gemini-nano-multimodal-input</code>.
        Set it to Enabled.</li>
      <li>Also enable
        <code class="inline">chrome://flags/#prompt-api-for-gemini-nano</code> and
        <code class="inline">chrome://flags/#optimization-guide-on-device-model</code>
        (pick "Enabled BypassPerfRequirement" for the last one if you see
        that option — it stops Chrome from quietly deciding your computer
        isn't good enough).</li>
      <li>Click Relaunch at the bottom of the flags page to restart
        Chrome.</li>
      <li>The model (about 2–4 GB) downloads in the background. Give it
        10–30 minutes on a decent connection. You can hurry it along: go
        to <code class="inline">chrome://components</code>, find "Optimization Guide On
        Device Model", and click "Check for update". Keep Chrome open until
        it shows a version number instead of 0.0.0.0.</li>
      <li>Check it worked: open any page, press F12, and in the Console
        type <code class="inline">await LanguageModel.availability()</code> and press
        Enter. If it says "available", you're done.</li>
    </ol>
  </section>

  <section class="panel" aria-labelledby="h-trouble">
    <h2 id="h-trouble">If it doesn't say "available"</h2>
    <ul class="setup-troubleshoot">
      <li>"downloadable" or "downloading" — the model is still coming
        down. Wait a bit and check again.</li>
      <li>"unavailable" — this computer can't run the model (usually the
        graphics/memory bar). The Booth still works — readings use the
        cloud instead, from your approved summary.</li>
      <li>On a laptop, plug in — Chrome can switch the model off while
        Battery Saver is on.</li>
    </ul>
  </section>

  <footer>The Brass Booth</footer>
  `;

  const badge = root.querySelector("#setup-badge")!;
  const note = root.querySelector("#setup-note")!;

  function renderReport(report: NanoReport): void {
    // Machine detail stays in the log — the panel shows plain language.
    console.debug("[brass-booth] setup check:", report.detail);
    const copy = setupStatusCopy(report);
    badge.className = copy.badgeClass;
    badge.textContent = copy.badge;
    note.textContent = copy.note;
  }

  function check(): void {
    badge.className = "badge badge--checking";
    badge.textContent = "Checking…";
    note.textContent =
      "Checking whether this device can create readings privately…";
    void checkNanoAvailability().then(renderReport);
  }

  root.querySelector("#setup-recheck")!.addEventListener("click", check);
  if (opts.onBack) {
    root.querySelector("#btn-back")!.addEventListener("click", () => opts.onBack!());
  }
  check();
}
