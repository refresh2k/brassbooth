import "./style.css";
import "./styles/grimoire-layer.css";
import "./styles/themes.css";
import "./styles/desktop.css";
import "./styles/modern.css";
import { mountCalendarView } from "./calendar-view";
import { mountChartView } from "./chart-view";
import { mountCrystalsView } from "./crystals-view";
import { mountDiaryView } from "./diary-view";
import { INTERVIEW_OPEN_QUESTIONS } from "./interview-steps";
import { mountInterviewView } from "./interview-view";
import { mountOuijaView } from "./ouija-view";
import { mountPalmView } from "./palm-view";
import { mountRunesView } from "./runes-view";
import { mountSettingsView } from "./settings-view";
import { mountSetupView } from "./setup-view";
import { mountSummaryView } from "./summary-view";
import { mountTarotView } from "./tarot-view";
import { mountTodayView } from "./today-view";
import { mountWheelStage } from "./wheel-stage";
import { startEntryWarmup } from "./entry-warmup";
import { armFirstScroll } from "./first-scroll";
import {
  getBirthData,
  getBirthMoment,
  getTurns,
  saveBirthMoment,
} from "./store";
import { mountStarfield } from "./starfield";
import { mountGrimoireEnhancer } from "./grimoire";
import { applyTheme, getTheme } from "./theme";
import { preloadAfterFirstRender } from "./preload";

const app = document.querySelector<HTMLDivElement>("#app")!;

// Booth style before first paint: persisted choice, Witchy default.
applyTheme(getTheme());
mountStarfield();
mountGrimoireEnhancer();

type Stage = "wheel" | "interview" | "app";
type Route =
  | "today"
  | "chart"
  | "tarot"
  | "crystals"
  | "runes"
  | "calendar"
  | "diary"
  | "ouija"
  | "palm"
  | "settings"
  | "setup"
  | "summary";

let stage: Stage = "wheel";
let interviewDone = false;

function currentRoute(): Route {
  const hash = window.location.hash;
  if (hash.startsWith("#/chart")) return "chart";
  if (hash.startsWith("#/tarot")) return "tarot";
  if (hash.startsWith("#/crystals")) return "crystals";
  if (hash.startsWith("#/runes")) return "runes";
  if (hash.startsWith("#/calendar")) return "calendar";
  if (hash.startsWith("#/diary")) return "diary";
  if (hash.startsWith("#/oracle")) return "ouija";
  // #/oracle is the live route for the Ouija tab (internal name kept).
  if (hash.startsWith("#/ouija")) return "ouija";
  if (hash.startsWith("#/palm")) return "palm";
  // #/status is a retired alias: Status merged into Settings.
  if (hash.startsWith("#/status")) return "settings";
  if (hash.startsWith("#/settings")) return "settings";
  if (hash.startsWith("#/setup")) return "setup";
  if (hash.startsWith("#/summary")) return "summary";
  return "today";
}

const NAV_ICONS = {
  today: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`,
  tarot: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M12 8l1.6 3.2L17 12l-3.4.8L12 16l-1.6-3.2L7 12l3.4-.8z"/></svg>`,
  chart: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/></svg>`,
  crystals: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 6 8l6 14 6-14-6-6Z"/><path d="M6 8h12"/></svg>`,
  runes: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v18M9 6l8 5-8 5"/></svg>`,
  calendar: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>`,
  diary: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/></svg>`,
  ouija: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  palm: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 11V6a2 2 0 0 0-4 0v4M14 10V4a2 2 0 0 0-4 0v6M10 10V5a2 2 0 0 0-4 0v9a6 6 0 0 0 12 0v-3a2 2 0 0 0-4 0"/></svg>`,
  settings: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`,
  more: `<svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>`,
};

const MORE_ROUTES = new Set<Route>([
  "chart",
  "diary",
  "calendar",
  "today",
  "crystals",
  "settings",
]);

function renderAppNav(): string {
  return `
  <nav class="topnav" aria-label="Primary">
    <a class="wordmark" href="#/today">The Brass Booth</a>
    <button type="button" id="nav-toggle" aria-label="Menu" aria-expanded="false">☰</button>
    <div class="nav-links">
      <a href="#/tarot" data-route="tarot">Tarot</a>
      <a href="#/runes" data-route="runes">Runes</a>
      <a href="#/oracle" data-route="ouija">Ouija</a>
      <a href="#/palm" data-route="palm">Palm</a>
      <a href="#/chart" data-route="chart">Chart</a>
      <a href="#/diary" data-route="diary">Diary</a>
      <a href="#/calendar" data-route="calendar">Calendar</a>
      <a href="#/today" data-route="today">Today</a>
      <a href="#/crystals" data-route="crystals">Cabinet</a>
      <a href="#/settings" data-route="settings">Settings</a>
    </div>
    <a id="settings-gear" class="nav-gear" href="#/settings" data-route="settings" aria-label="Settings">⚙</a>
  </nav>
  <main id="view"></main>
  <div class="mobile-more-backdrop" id="mobile-more-backdrop" hidden></div>
  <nav class="mobile-more-sheet" id="mobile-more-sheet" aria-label="More destinations" hidden>
    <a href="#/chart" data-route="chart">${NAV_ICONS.chart}<span>Chart</span></a>
    <a href="#/diary" data-route="diary">${NAV_ICONS.diary}<span>Diary</span></a>
    <a href="#/calendar" data-route="calendar">${NAV_ICONS.calendar}<span>Calendar</span></a>
    <a href="#/today" data-route="today">${NAV_ICONS.today}<span>Today</span></a>
    <a href="#/crystals" data-route="crystals">${NAV_ICONS.crystals}<span>Cabinet</span></a>
    <a href="#/settings" data-route="settings">${NAV_ICONS.settings}<span>Settings</span></a>
  </nav>
  <nav class="mobile-dock" aria-label="Quick navigation">
    <a href="#/tarot" data-route="tarot">${NAV_ICONS.tarot}<span>Tarot</span></a>
    <a href="#/runes" data-route="runes">${NAV_ICONS.runes}<span>Runes</span></a>
    <a href="#/oracle" data-route="ouija">${NAV_ICONS.ouija}<span>Ouija</span></a>
    <a href="#/palm" data-route="palm">${NAV_ICONS.palm}<span>Palm</span></a>
    <button type="button" id="dock-more" aria-label="More destinations" aria-expanded="false" aria-controls="mobile-more-sheet">${NAV_ICONS.more}<span>More</span></button>
  </nav>
  `;
}

function mountApp(): void {
  app.innerHTML = renderAppNav();
  // Add matching navigation icons to the desktop nav tabs.
  app.querySelectorAll<HTMLAnchorElement>(".topnav .nav-links a[data-route]").forEach((a) => {
    const key = a.dataset.route as keyof typeof NAV_ICONS | undefined;
    if (key && key in NAV_ICONS) {
      a.insertAdjacentHTML("afterbegin", NAV_ICONS[key]);
    }
  });
  const toggle = app.querySelector<HTMLButtonElement>("#nav-toggle")!;
  const dockMore = app.querySelector<HTMLButtonElement>("#dock-more");
  const links = app.querySelector(".nav-links")!;
  const moreSheet = app.querySelector<HTMLElement>("#mobile-more-sheet");
  const moreBackdrop = app.querySelector<HTMLElement>("#mobile-more-backdrop");
  const setMoreOpen = (open: boolean): void => {
    if (moreSheet) moreSheet.hidden = !open;
    if (moreBackdrop) moreBackdrop.hidden = !open;
    dockMore?.setAttribute("aria-expanded", open ? "true" : "false");
    dockMore?.classList.toggle("open", open);
  };
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  dockMore?.addEventListener("click", () => {
    setMoreOpen(Boolean(moreSheet?.hidden));
  });
  moreBackdrop?.addEventListener("click", () => setMoreOpen(false));
  moreSheet?.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("a")) setMoreOpen(false);
  });
  links.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("a")) {
      links.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (moreSheet && !moreSheet.hidden) setMoreOpen(false);
      if (links.classList.contains("open")) {
        links.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    }
  });
  enterStage();
}

function goTo(hash: string): void {
  if (window.location.hash === hash) render();
  else window.location.hash = hash;
}

/** Leave onboarding: interview complete, app shell up, land on Tarot. */
function enterBooth(): void {
  interviewDone = true;
  stage = "app";
  mountApp();
  // Background pre-generation starts before the landing paint: the
  // summary draft, the picked cards' tarot reading, and (once its
  // approval exists) today's reading plus its voice.
  void startEntryWarmup();
  goTo("#/tarot");
}

function render(): void {
  if (stage === "wheel") {
    app.innerHTML = `<main id="view"></main>`;
    enterStage();
    // Local-AI setup before starting: the start screen's setup
    // button lands here, with a way back — no app nav yet.
    if (window.location.hash.startsWith("#/setup")) {
      mountSetupView(app.querySelector("#view")!, {
        onBack: () => goTo("#/"),
      });
      return;
    }
    mountWheelStage(app.querySelector("#view")!, () => {
      stage = "interview";
      goTo("#/interview");
    });
    return;
  }
  if (stage === "interview") {
    app.innerHTML = `<main id="view"></main>`;
    enterStage();
    // Direct #/summary visits during the interview stage: review
    // within the stage, with a way back — no app nav until entry.
    if (window.location.hash.startsWith("#/summary")) {
      mountSummaryView(app.querySelector("#view")!, {
        onBack: () => goTo("#/interview"),
        onEnter: () => enterBooth(),
        onApproved: () => enterBooth(),
      });
      return;
    }
    mountInterviewView(app.querySelector("#view")!, {
      onComplete: () => enterBooth(),
    });
    return;
  }
  const route = currentRoute();
  if (route === "summary") {
    // Summary belongs to the interview flow: exempt from the
    // first-interaction scroll (and any previous arming is dropped).
    const summaryView = app.querySelector<HTMLElement>("#view")!;
    mountSummaryView(summaryView, {
      onApproved: () => goTo("#/today"),
    });
    armFirstScroll(summaryView, null);
    return;
  }
  // The interview lives outside navigation after onboarding; only an
  // unfinished interview may still open it (via the summary screen).
  if (
    window.location.hash.startsWith("#/interview") &&
    interviewDone
  ) {
    window.location.hash = "#/today";
    return;
  }
  if (window.location.hash.startsWith("#/interview")) {
    // The interview owns its scrolling: exempt (see
    // interview-scroll.test.ts), and any previous arming is dropped.
    const interviewView = app.querySelector<HTMLElement>("#view")!;
    mountInterviewView(interviewView, {
      onComplete: () => {
        interviewDone = true;
        void startEntryWarmup();
        goTo("#/tarot");
      },
    });
    armFirstScroll(interviewView, null);
    return;
  }
  app.querySelectorAll<HTMLAnchorElement>("[data-route]").forEach((a) => {
    if (a.dataset.route === route) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const dockMore = app.querySelector<HTMLButtonElement>("#dock-more");
  dockMore?.classList.toggle("active", MORE_ROUTES.has(route));
  const moreSheet = app.querySelector<HTMLElement>("#mobile-more-sheet");
  const moreBackdrop = app.querySelector<HTMLElement>("#mobile-more-backdrop");
  if (moreSheet) moreSheet.hidden = true;
  if (moreBackdrop) moreBackdrop.hidden = true;
  dockMore?.classList.remove("open");
  dockMore?.setAttribute("aria-expanded", "false");
  const view = app.querySelector<HTMLElement>("#view")!;
  if (route === "chart") mountChartView(view);
  else if (route === "tarot") mountTarotView(view);
  else if (route === "crystals") mountCrystalsView(view);
  else if (route === "runes") mountRunesView(view);
  else if (route === "calendar") mountCalendarView(view);
  else if (route === "diary") mountDiaryView(view);
  else if (route === "ouija") mountOuijaView(view);
  else if (route === "palm") mountPalmView(view);
  else if (route === "settings")
    mountSettingsView(view, {
      onReset: rebootToWheel,
      onResetInterview: () => {
        interviewDone = false;
        goTo("#/interview");
      },
    });
  else if (route === "setup") mountSetupView(view);
  else mountTodayView(view);
  // First-interaction scroll, armed per route from the shared target
  // table (main.ts is the only wiring point — views do no work).
  armFirstScroll(view, route);
}

window.addEventListener("hashchange", () => {
  render();
});

function enterStage(): void {
  app.querySelector("#view")?.classList.add("stage", "stage-enter");
}

/** Reset entry point, wired from the Settings screen. */
export function rebootToWheel(): void {
  stage = "wheel";
  interviewDone = false;
  goTo("#/");
}

async function boot(): Promise<void> {
  try {
    localStorage.removeItem("brass-booth-adult");
  } catch {
    // ignore
  }
  let moment = await getBirthMoment();
  if (!moment) {
    // One-time migration for pre-onboarding installs.
    const birth = await getBirthData();
    if (birth) {
      moment = {
        dateISO: birth.dateISO,
        timeHHMM: birth.timeHHMM,
        confirmedAt: Date.now(),
      };
      await saveBirthMoment(moment);
    }
  }
  if (!moment) {
    stage = "wheel";
    // A reload on the pre-start setup page stays there.
    if (window.location.hash.startsWith("#/setup")) render();
    else goTo("#/");
    return;
  }
  const answers = (await getTurns()).filter((t) => t.role === "answer");
  interviewDone =
    answers.filter((t) => (t.step ?? "open") === "open").length >=
    INTERVIEW_OPEN_QUESTIONS.length;
  if (!interviewDone && answers.length === 0) {
    // Fresh moment, interview untouched: start the interview.
    stage = "interview";
    goTo("#/interview");
    return;
  }
  stage = "app";
  mountApp();
  if (window.location.hash === "" || window.location.hash === "#/") {
    goTo("#/today");
  } else {
    render();
  }
}

void boot();

// Image cache warm-up: starts after first paint, never blocks it.
preloadAfterFirstRender();
