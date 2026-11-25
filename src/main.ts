import "./style.css";
import "./styles/grimoire-layer.css";
import "./styles/themes.css";
import "./styles/desktop.css";
import "./styles/modern.css";
import { mountCalendarView } from "./calendar-view";
import { mountChartView } from "./chart-view";
import { mountCrystalsView } from "./crystals-view";
import { mountDiaryView } from "./diary-view";
import { mountInterviewView } from "./interview-view";
import { mountOuijaView } from "./ouija-view";
import { mountPalmView } from "./palm-view";
import { mountRunesView } from "./runes-view";
import { mountSettingsView } from "./settings-view";
import { mountSummaryView } from "./summary-view";
import { mountTarotView } from "./tarot-view";
import { mountTodayView } from "./today-view";
import { mountWheelStage } from "./wheel-stage";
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
  if (hash.startsWith("#/ouija")) return "ouija";
  if (hash.startsWith("#/oracle")) return "ouija";
  if (hash.startsWith("#/palm")) return "palm";
  // #/status is a retired alias: Status merged into Settings.
  if (hash.startsWith("#/status")) return "settings";
  if (hash.startsWith("#/settings")) return "settings";
  if (hash.startsWith("#/summary")) return "summary";
  return "today";
}

function renderAppNav(): string {
  return `
  <nav class="topnav" aria-label="Primary">
    <a class="wordmark" href="#/today">The Brass Booth</a>
    <button type="button" id="nav-toggle" aria-label="Menu" aria-expanded="false">☰</button>
    <div class="nav-links">
      <a href="#/tarot" data-route="tarot">Tarot</a>
      <a href="#/chart" data-route="chart">Chart</a>
      <a href="#/crystals" data-route="crystals">Cabinet</a>
      <a href="#/runes" data-route="runes">Runes</a>
      <a href="#/calendar" data-route="calendar">Calendar</a>
      <a href="#/diary" data-route="diary">Diary</a>
      <a href="#/ouija" data-route="ouija">Oracle</a>
      <a href="#/palm" data-route="palm">Palm</a>
      <a href="#/today" data-route="today">Today</a>
      <a href="#/settings" data-route="settings">Settings</a>
    </div>
    <a id="settings-gear" class="nav-gear" href="#/settings" data-route="settings" aria-label="Settings">⚙</a>
  </nav>
  <main id="view"></main>
  <nav class="mobile-dock" aria-label="Quick navigation">
    <a href="#/today" data-route="today">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
      <span>Today</span>
    </a>
    <a href="#/tarot" data-route="tarot">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M12 8l1.6 3.2L17 12l-3.4.8L12 16l-1.6-3.2L7 12l3.4-.8z"/></svg>
      <span>Tarot</span>
    </a>
    <a href="#/chart" data-route="chart">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/></svg>
      <span>Chart</span>
    </a>
    <a href="#/ouija" data-route="ouija">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
      <span>Oracle</span>
    </a>
    <button type="button" id="dock-more" aria-label="More destinations" aria-expanded="false">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>
      <span>More</span>
    </button>
  </nav>
  `;
}

function mountApp(): void {
  app.innerHTML = renderAppNav();
  const toggle = app.querySelector<HTMLButtonElement>("#nav-toggle")!;
  const dockMore = app.querySelector<HTMLButtonElement>("#dock-more");
  const links = app.querySelector(".nav-links")!;
  const setMenuOpen = (open: boolean): void => {
    links.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    dockMore?.setAttribute("aria-expanded", open ? "true" : "false");
    dockMore?.classList.toggle("active", open);
  };
  toggle.addEventListener("click", () => {
    setMenuOpen(!links.classList.contains("open"));
  });
  dockMore?.addEventListener("click", () => {
    const next = !links.classList.contains("open");
    setMenuOpen(next);
    if (next) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
  links.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("a")) {
      setMenuOpen(false);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && links.classList.contains("open")) {
      setMenuOpen(false);
    }
  });
  enterStage();
}

function goTo(hash: string): void {
  if (window.location.hash === hash) render();
  else window.location.hash = hash;
}

/** Leave onboarding: interview complete, app shell up, land on Today. */
function enterBooth(): void {
  interviewDone = true;
  stage = "app";
  mountApp();
  goTo("#/today");
}

function render(): void {
  if (stage === "wheel") {
    app.innerHTML = `<main id="view"></main>`;
    enterStage();
    mountWheelStage(app.querySelector("#view")!, () => {
      stage = "interview";
      goTo("#/interview");
    });
    return;
  }
  if (stage === "interview") {
    app.innerHTML = `<main id="view"></main>`;
    enterStage();
    // The completion screen's summary button: review within the
    // interview stage, with a way back — no app nav until entry.
    if (window.location.hash.startsWith("#/summary")) {
      mountSummaryView(app.querySelector("#view")!, {
        onBack: () => goTo("#/interview"),
        onEnter: () => enterBooth(),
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
    mountSummaryView(summaryView);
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
        goTo("#/today");
      },
    });
    armFirstScroll(interviewView, null);
    return;
  }
  app.querySelectorAll<HTMLAnchorElement>("[data-route]").forEach((a) => {
    if (a.dataset.route === route) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const view = app.querySelector<HTMLElement>("#view")!;
  if (route === "chart") mountChartView(view);
  else if (route === "tarot") mountTarotView(view);
  else if (route === "crystals") mountCrystalsView(view);
  else if (route === "runes") mountRunesView(view);
  else if (route === "calendar") mountCalendarView(view);
  else if (route === "diary") mountDiaryView(view);
  else if (route === "ouija") mountOuijaView(view);
  else if (route === "palm") mountPalmView(view);
  else if (route === "settings") mountSettingsView(view, { onReset: rebootToWheel });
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
    goTo("#/");
    return;
  }
  const answers = (await getTurns()).filter((t) => t.role === "answer");
  interviewDone = answers.filter((t) => (t.step ?? "open") === "open").length >= 6;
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
