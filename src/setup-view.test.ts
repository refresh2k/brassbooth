import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mountSetupView, setupStatusCopy } from "./setup-view";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const VIEW = src("setup-view.ts");
const MAIN = src("main.ts");
const WHEEL = src("wheel-stage.ts");
const SETTINGS = src("settings-view.ts");

const G = globalThis as Record<string, unknown>;
const REAL_LM = G.LanguageModel;
const REAL_AI = G.ai;

beforeEach(() => {
  delete G.LanguageModel;
  delete G.ai;
});

afterEach(() => {
  if (REAL_LM === undefined) delete G.LanguageModel;
  else G.LanguageModel = REAL_LM;
  if (REAL_AI === undefined) delete G.ai;
  else G.ai = REAL_AI;
});

function mountPage(): {
  html: () => string;
  badge: { className: string; textContent: string };
  note: { textContent: string };
  clickRecheck: () => void;
} {
  let rootHtml = "";
  const badge = { className: "", textContent: "" };
  const note = { textContent: "" };
  const clicks: Array<() => void> = [];
  const root = {
    set innerHTML(v: string) {
      rootHtml = v;
    },
    get innerHTML(): string {
      return rootHtml;
    },
    querySelector(sel: string): unknown {
      if (sel === "#setup-badge") return badge;
      if (sel === "#setup-note") return note;
      if (sel === "#setup-recheck") {
        return {
          addEventListener(type: string, fn: () => void): void {
            if (type === "click") clicks.push(fn);
          },
        };
      }
      return null;
    },
  };
  mountSetupView(root as unknown as HTMLElement);
  return {
    html: () => rootHtml,
    badge,
    note,
    clickRecheck: () => clicks.forEach((fn) => fn()),
  };
}


describe("setup instructions page", () => {
  it("explains the port plainly: the Booth's own model, through this site", () => {
    expect(VIEW).toContain("How readings work");
    expect(VIEW).toContain("Booth's own model");
    expect(VIEW).toContain("reached through this site");
    expect(VIEW).toContain("no\n    account to make");
    // No on-device model setup, no downloads, no browser flags.
    expect(VIEW).not.toContain("Gemini Nano");
    expect(VIEW).not.toContain("chrome://flags");
    expect(VIEW).not.toContain("LanguageModel.availability");
    expect(VIEW).not.toContain("Set up local AI");
  });

  it("renders the Booth block: birth data stays, only an approved summary is sent", () => {
    const flat = VIEW.replace(/\s+/g, " ");
    expect(flat).toContain("What stays on your device");
    expect(flat).toContain("stored on this device only");
    expect(flat).toContain("What is sent");
    expect(flat).toContain("Only the short summary you review and approve");
  });

  it("maps probe reports to plain language", () => {
    for (const report of [
      { status: "available", detail: "d", api: "language-model" },
      { status: "downloadable", detail: "d", api: "language-model" },
      { status: "unavailable", detail: "d", api: "none" },
      { status: "unavailable", detail: "d", api: "language-model" },
    ] as const) {
      const copy = setupStatusCopy(report);
      expect(copy.badge).toBe("Through this site");
      expect(copy.note).toContain("Booth's own model");
      expect(copy.note).toContain("stays on this device");
      expect(copy.badge).not.toContain("Nano");
      expect(copy.note).not.toContain("LanguageModel");
      expect(copy.note).not.toContain("downloading");
    }
  });

  it("shows the visitor the plain status with no probe or recheck", () => {
    const page = mountPage();
    expect(page.html()).toContain("The short version");
    expect(page.html()).toContain("Through this site");
    expect(page.html()).toContain("nothing to download");
  });

  it("keeps the #/setup route and mount, but is no tab in the top nav", () => {
    // Router: the setup hash resolves and mounts the view.
    expect(MAIN).toContain('if (hash.startsWith("#/setup")) return "setup";');
    expect(MAIN).toContain('import { mountSetupView } from "./setup-view";');
    expect(MAIN).toContain("mountSetupView(view);");
    // No Setup tab: neither the desktop tab row…
    const links = MAIN.match(/<div class="nav-links">[\s\S]*?<\/div>/)?.[0] ?? "";
    expect(links).not.toContain('data-route="setup"');
    // …nor the mobile More sheet…
    const sheet =
      MAIN.match(/<nav class="mobile-more-sheet"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(sheet).not.toContain('data-route="setup"');
    // …so Setup leaves the More highlight and the nav icons too.
    const more = MAIN.match(/const MORE_ROUTES[\s\S]*?\]\)/)?.[0] ?? "";
    expect(more).not.toContain('"setup"');
    expect(MAIN).not.toContain("NAV_ICONS.setup");
  });

  it("is reached from the start screen and from Settings instead", () => {
    // Start screen: a setup button next to the confirm, before starting.
    expect(WHEEL).toContain('href="#/setup"');
    expect(WHEEL).toContain("How readings work");
    // The wheel stage routes that hash to the setup view with a way back.
    expect(MAIN).toContain("onBack: () => goTo");
    // Settings: the How readings work panel links the setup page.
    const device =
      SETTINGS.match(/aria-labelledby="h-device"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(device).toContain('href="#/setup"');
    expect(device).toContain("How readings work");
  });

  it("offers a back button only when the caller passes onBack", () => {
    expect(VIEW).toContain("opts: { onBack?: () => void }");
    expect(VIEW).toContain("Back to start");
  });

  it("styles the page with the booth's own plates and badges", () => {
    // Masthead + panels + footer, like every other view.
    expect(VIEW).toContain('class="masthead slim"');
    expect(VIEW).toContain('class="panel"');
    expect(VIEW).toContain("<footer>The Brass Booth</footer>");
    expect(VIEW).toContain("badge--in-cloud-fallback");
  });

});
