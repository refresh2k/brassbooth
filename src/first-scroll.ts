/**
 * First-interaction scroll: on every app page the intro/masthead block
 * is for arriving. The first time the visitor actually uses the page —
 * one click on a control, or the first input typed into a text field —
 * the page scrolls just enough to slide the intro out of view and land
 * the page's first working section at the top of the viewport, below
 * the sticky brass bar. Once per view mount; never on load, never
 * twice, and never yanks a visitor who already scrolled past the
 * target on their own.
 *
 * One shared mechanism: views do no work here. main.ts arms it per
 * route from FIRST_SCROLL_TARGETS below (data, not per-view code).
 * The interview and summary steps stay exempt — that flow owns its
 * scrolling already (see interview-scroll.test.ts).
 */

/** Routed views with a first-interaction scroll target. */
export type FirstScrollViewId =
  | "today"
  | "chart"
  | "tarot"
  | "crystals"
  | "runes"
  | "calendar"
  | "diary"
  | "ouija"
  | "palm"
  | "settings";

/**
 * First working section per view (never the intro panel):
 *
 * today    #today-main                    Daily horoscope panel
 * chart    #chart-result                  Wheel section
 * tarot    section[aria-label="Draw"]     Cards + draw button section
 * crystals section[aria-label="Search"]   Situation search section
 * runes    .rune-panel                    Pouch/result section
 * calendar section[aria-label="Month"]    Month grid section
 * diary    section[aria-labelledby="h-compose"]  Today's-entry composer
 * ouija    section[aria-label="Ask"]      Ask-form section
 * palm     section[aria-label="Palm photo"]  Photo pick section
 * settings section[aria-labelledby="h-device"]  First panel (on-device check)
 */
export const FIRST_SCROLL_TARGETS: Record<FirstScrollViewId, string> = {
  today: "#today-main",
  chart: "#chart-result",
  tarot: 'section[aria-label="Draw"]',
  crystals: 'section[aria-label="Search"]',
  runes: ".rune-panel",
  calendar: 'section[aria-label="Month"]',
  diary: 'section[aria-labelledby="h-compose"]',
  ouija: 'section[aria-label="Ask"]',
  palm: 'section[aria-label="Palm photo"]',
  settings: 'section[aria-labelledby="h-device"]',
};

/**
 * Clicks that count as "using the page": a click landing on (or
 * inside) any of these. Native controls cover the buttons, selects,
 * cards, pouch, date cells, and list options; the roles cover the
 * chart wheel's SVG planet/house nodes; ouija cells are named for
 * the board. Clicks on plain reading text select it — never scroll.
 */
export const FIRST_SCROLL_CLICK_SELECTOR =
  'button, select, input, textarea, a, label, summary, details, ' +
  '[role="button"], [role="option"], [role="listbox"], .ouija-cell';

/** A click target qualifies when it sits on a control. Pure. */
export function isFirstScrollClick(target: unknown): boolean {
  if (
    target === null ||
    target === undefined ||
    typeof (target as Element).closest !== "function"
  ) {
    return false;
  }
  return (
    (target as Element).closest(FIRST_SCROLL_CLICK_SELECTOR) !== null
  );
}

/** Breathing room between the sticky bar and the landed section. */
export const FIRST_SCROLL_MARGIN = 8;

/** Geometry for the scroll decision, in client coords. Pure input. */
export interface FirstScrollGeometry {
  /** Target section's top edge. */
  targetTop: number;
  /** Sticky brass bar's bottom edge (0 when absent). */
  navBottom: number;
}

/**
 * Page scroll delta (+down) landing the target's top just below the
 * sticky bar. Returns 0 when the target already sits at or above the
 * bar — the desktop no-op, and never yanks a visitor who scrolled
 * past it on their own. Pure.
 */
export function firstScrollDelta(g: FirstScrollGeometry): number {
  const delta = Math.round(g.targetTop - g.navBottom - FIRST_SCROLL_MARGIN);
  return delta > 0 ? delta : 0;
}

const armedCleanups = new WeakMap<HTMLElement, () => void>();

/** Drop any arming on this root (route change, exempt view). */
export function disarmFirstScroll(root: HTMLElement): void {
  const cleanup = armedCleanups.get(root);
  if (cleanup !== undefined) {
    armedCleanups.delete(root);
    cleanup();
  }
}

/**
 * Arm the one-shot scroll for a freshly mounted view: the first
 * qualifying click/input/change scrolls to this route's target from
 * FIRST_SCROLL_TARGETS, then disarms. A null or unmapped view id
 * only disarms — the interview/summary path. Never scrolls here;
 * the scroll runs inside the interaction handler only.
 */
export function armFirstScroll(root: HTMLElement, viewId: string | null): void {
  disarmFirstScroll(root);
  const selector =
    viewId === null
      ? undefined
      : FIRST_SCROLL_TARGETS[viewId as FirstScrollViewId];
  if (selector === undefined) return;
  let fired = false;
  const cleanup = (): void => {
    root.removeEventListener("click", onClick);
    root.removeEventListener("input", onInput);
    root.removeEventListener("change", onChange);
  };
  const fire = (): void => {
    if (fired) return;
    fired = true;
    armedCleanups.delete(root);
    cleanup();
    const target = root.querySelector<HTMLElement>(selector);
    if (target === null || !target.isConnected) return;
    // The brass bar is sticky (position: sticky, top: 0 on every
    // width), so the target lands below its live bottom edge —
    // never scrolled under it.
    const nav = document.querySelector(".topnav");
    const navBottom =
      nav === null ? 0 : Math.max(0, nav.getBoundingClientRect().bottom);
    const delta = firstScrollDelta({
      targetTop: target.getBoundingClientRect().top,
      navBottom,
    });
    if (delta === 0) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.scrollBy({ top: delta, behavior: reduced ? "auto" : "smooth" });
  };
  const onClick = (e: Event): void => {
    if (!isFirstScrollClick(e.target)) return;
    fire();
  };
  const onInput = (): void => {
    fire();
  };
  const onChange = (): void => {
    fire();
  };
  root.addEventListener("click", onClick);
  root.addEventListener("input", onInput);
  root.addEventListener("change", onChange);
  armedCleanups.set(root, cleanup);
}
