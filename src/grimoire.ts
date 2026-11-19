/**
 * Grimoire decorative enhancer: an astronomical divider beneath each
 * masthead, corner rivets/filigree on every grimoire plate, and the
 * brass-actuator class on primary triggers. Decorative only — no copy,
 * state, routing, or calculation logic is touched. Idempotent, and a
 * MutationObserver keeps async-injected panels (gates) consistent too.
 */

const DIVIDER_SVG = `<svg viewBox="0 0 440 48" role="img" aria-label="Astronomical divider" aria-hidden="true">` +
  `<line class="gd-rule" x1="10" y1="24" x2="170" y2="24"/>` +
  `<line class="gd-ticks" x1="10" y1="24" x2="170" y2="24"/>` +
  `<line class="gd-rule" x1="270" y1="24" x2="430" y2="24"/>` +
  `<line class="gd-ticks" x1="270" y1="24" x2="430" y2="24"/>` +
  `<circle class="gd-dot" cx="10" cy="24" r="2"/>` +
  `<circle class="gd-dot" cx="430" cy="24" r="2"/>` +
  `<path class="gd-spark" d="M162,20 L165,24 L162,28 L159,24 Z"/>` +
  `<path class="gd-spark" d="M278,20 L281,24 L278,28 L275,24 Z"/>` +
  `<path class="gd-moon" d="M199,15.6 A11,11 0 1,0 199,32.4 A8.5,8.5 0 1,1 199,15.6 Z"/>` +
  `<path class="gd-moon" d="M241,15.6 A11,11 0 1,1 241,32.4 A8.5,8.5 0 1,0 241,15.6 Z"/>` +
  `<rect class="gd-star" x="212.5" y="16.5" width="15" height="15"/>` +
  `<rect class="gd-star" x="212.5" y="16.5" width="15" height="15" transform="rotate(45 220 24)"/>` +
  `<circle class="gd-core" cx="220" cy="24" r="2.6"/>` +
  `</svg>`;

const CORNER_SVG = `<svg viewBox="0 0 28 28" aria-hidden="true">` +
  `<path class="gc-line" d="M27,4 H11 Q4,4 4,11 V27"/>` +
  `<path class="gc-line gc-inner" d="M27,9 H12 Q9,9 9,12 V27"/>` +
  `<circle class="gc-rivet" cx="4" cy="4" r="2.4"/>` +
  `</svg>`;

const CORNERS_HTML =
  `<span class="grimoire-corner tl" aria-hidden="true">${CORNER_SVG}</span>` +
  `<span class="grimoire-corner tr" aria-hidden="true">${CORNER_SVG}</span>` +
  `<span class="grimoire-corner bl" aria-hidden="true">${CORNER_SVG}</span>` +
  `<span class="grimoire-corner br" aria-hidden="true">${CORNER_SVG}</span>`;

const DIVIDER_HTML =
  `<div class="grimoire-divider" aria-hidden="true">${DIVIDER_SVG}</div>`;

function decoratePanel(panel: Element): void {
  panel.classList.add("grimoire-plate");
  if (panel.querySelector(":scope > .grimoire-corner")) return;
  panel.insertAdjacentHTML("afterbegin", CORNERS_HTML);
}

function decorateMasthead(head: Element): void {
  const next = head.nextElementSibling;
  if (next && next.classList.contains("grimoire-divider")) return;
  head.insertAdjacentHTML("afterend", DIVIDER_HTML);
}

function decorateButton(btn: Element): void {
  btn.classList.add("brass-actuator");
}

/** Decorate one element (if it matches) plus all matching descendants. */
export function enhanceGrimoire(root: ParentNode): void {
  const self =
    root instanceof Element ? root : null;
  const panels: Element[] = [];
  const heads: Element[] = [];
  const buttons: Element[] = [];
  if (self) {
    if (self.classList.contains("panel")) panels.push(self);
    if (self.classList.contains("masthead")) heads.push(self);
    if (self instanceof HTMLButtonElement && self.classList.contains("gold")) {
      buttons.push(self);
    }
  }
  if (root instanceof Document || root instanceof Element) {
    panels.push(...root.querySelectorAll(".panel"));
    heads.push(...root.querySelectorAll("header.masthead"));
    buttons.push(...root.querySelectorAll("button.gold"));
  }
  for (const p of panels) decoratePanel(p);
  for (const h of heads) decorateMasthead(h);
  for (const b of buttons) decorateButton(b);
}

/** Decorate the live tree once, then keep async-injected nodes themed. */
export function mountGrimoireEnhancer(): void {
  enhanceGrimoire(document);
  const app = document.querySelector("#app");
  if (!app) return;
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element) enhanceGrimoire(node);
      }
    }
  });
  observer.observe(app, { childList: true, subtree: true });
}
