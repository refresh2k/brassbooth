import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mountSetupView, setupStatusCopy } from "./setup-view";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const VIEW = src("setup-view.ts");
const MAIN = src("main.ts");
const STYLE = src("style.css");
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

async function waitFor(cond: () => boolean, what: string): Promise<void> {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > 5000) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

describe("setup instructions page", () => {
  it("renders the shared setup steps with literal chrome URLs", () => {
    expect(VIEW).toContain("Set up local AI");
    expect(VIEW).toContain("chrome://flags/#prompt-api-for-gemini-nano-multimodal-input");
    expect(VIEW).toContain("chrome://flags/#prompt-api-for-gemini-nano");
    expect(VIEW).toContain("chrome://flags/#optimization-guide-on-device-model");
    expect(VIEW).toContain("Enabled BypassPerfRequirement");
    expect(VIEW).toContain("chrome://components");
    expect(VIEW).toContain("await LanguageModel.availability()");
    expect(VIEW).toContain("139 or newer");
    expect(VIEW).toContain("Battery Saver");
    // The chrome:// URLs are steps shown as text, never links —
    // browsers block pages from linking to them.
    expect(VIEW).not.toContain('href="chrome:');
  });

  it("renders the Booth block: on-device readings, approved summary, strict mode", () => {
    const flat = VIEW.replace(/\s+/g, " ");
    expect(flat).toContain("What local AI does in the Booth");
    expect(flat).toContain("Your readings are done on your device with Gemini Nano");
    expect(flat).toContain("only a short summary you approve ever goes to the cloud");
    expect(flat).toContain("readings use the cloud instead (from your approved summary)");
    expect(flat).toContain("strict on-device mode in Settings");
    expect(flat).toContain("readings won't run at all until Nano is ready");
  });

  it("maps probe reports to plain language", () => {
    expect(
      setupStatusCopy({ status: "available", detail: "d", api: "language-model" }),
    ).toMatchObject({ badge: "On this device", badgeClass: "badge badge--on-device" });
    expect(
      setupStatusCopy({ status: "downloadable", detail: "d", api: "language-model" }).badge,
    ).toBe("Downloading…");
    expect(
      setupStatusCopy({ status: "unavailable", detail: "d", api: "none" }).note,
    ).toContain("doesn't carry the on-device model");
    const cantRun = setupStatusCopy({
      status: "unavailable",
      detail: "d",
      api: "language-model",
    });
    expect(cantRun.badge).toBe("Using the cloud");
    expect(cantRun.note).toContain("can't run the on-device model");
    // No model names or machine detail in the visitor-facing copy.
    for (const report of [
      { status: "available", detail: "d", api: "language-model" },
      { status: "downloadable", detail: "d", api: "language-model" },
      { status: "unavailable", detail: "d", api: "none" },
      { status: "unavailable", detail: "d", api: "language-model" },
    ] as const) {
      const copy = setupStatusCopy(report);
      expect(copy.badge).not.toContain("Nano");
      expect(copy.note).not.toContain("LanguageModel");
    }
  });

  it("shows the visitor their own probe status, and Check again re-reads it", async () => {
    const page = mountPage();
    expect(page.html()).toContain("Your setup right now");
    // Mount arms the probe: the checking plate shows first.
    expect(page.badge.textContent).toBe("Checking…");
    // Node has no Prompt API surface, so the probe lands on api "none".
    await waitFor(() => page.note.textContent.includes("doesn't carry"), "probe status");
    expect(page.badge.textContent).toBe("Using the cloud");

    G.LanguageModel = { availability: async () => "available" };
    page.clickRecheck();
    await waitFor(
      () => page.note.textContent.includes("right here on your device"),
      "recheck status",
    );
    expect(page.badge.textContent).toBe("On this device");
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
    expect(WHEEL).toContain("Set up local AI");
    // The wheel stage routes that hash to the setup view with a way back.
    expect(MAIN).toContain("onBack: () => goTo");
    // Settings: the Private readings panel links the setup page.
    const device =
      SETTINGS.match(/aria-labelledby="h-device"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(device).toContain('href="#/setup"');
    expect(device).toContain("Set up local AI");
  });

  it("offers a back button only when the caller passes onBack", () => {
    expect(VIEW).toContain("opts: { onBack?: () => void }");
    expect(VIEW).toContain("Back to start");
  });

  it("styles the steps with the booth's own plates, pills, and badges", () => {
    // Masthead + panels + footer, like every other view.
    expect(VIEW).toContain('class="masthead slim"');
    expect(VIEW).toContain('class="panel"');
    expect(VIEW).toContain("<footer>The Brass Booth</footer>");
    // Status reuses the Settings badge vocabulary.
    expect(VIEW).toContain("badge--on-device");
    expect(VIEW).toContain("badge--checking");
    expect(VIEW).toContain("badge--in-cloud-fallback");
    // Steps use the booth's code pills; the stylesheet keeps long
    // chrome:// URLs inside narrow plates.
    expect(VIEW).toContain('code class="inline"');
    expect(STYLE).toContain(".setup-steps");
    expect(STYLE).toContain(".setup-steps code.inline");
  });
});
