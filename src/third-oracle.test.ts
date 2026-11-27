import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cleanGeneratedText } from "./clean-text";
import { buildBrassmasterInput } from "./ouija-view";
import { NORMAL_VOICE, ROAST_VOICE } from "./voice";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const OUIJA_VIEW = src("ouija-view.ts");
const SETTINGS_VIEW = src("settings-view.ts");
const STYLE = src("style.css");
const TAROT_VIEW = src("tarot-view.ts");

describe("oracle selector dropdown", () => {
  it("is a styled select, not a row of card buttons", () => {
    expect(OUIJA_VIEW).toContain('<select id="oracle-select"');
    expect(OUIJA_VIEW).not.toContain("oracle-row");
    expect(OUIJA_VIEW).not.toContain("deck-card");
  });

  it("lists every oracle in ORACLES by name", () => {
    const picker = OUIJA_VIEW.slice(OUIJA_VIEW.indexOf("oracle-select"));
    expect(picker).toContain("for (const o of ORACLES)");
    expect(picker).toContain('document.createElement("option")');
    expect(picker).toContain("opt.textContent = o.name");
  });

  it("shows the current oracle's blurb under the select", () => {
    expect(OUIJA_VIEW).toContain('id="oracle-blurb"');
    expect(OUIJA_VIEW).toContain("ORACLES.find((o) => o.id === oracle)?.blurb");
    expect(STYLE).toContain(".picker-blurb");
  });

  it("persists the choice and remounts on change", () => {
    const handler = OUIJA_VIEW.slice(
      OUIJA_VIEW.indexOf('querySelector<HTMLSelectElement>("#oracle-select")'),
      OUIJA_VIEW.indexOf('querySelector<HTMLFormElement>("#ouija-form")'),
    );
    expect(handler).toContain('addEventListener("change"');
    expect(handler).toContain("setOracle(id)");
    expect(handler).toContain("mountOuijaView(root)");
  });
});

describe("booth style selector dropdown", () => {
  it("is a styled select, not a row of card buttons", () => {
    expect(SETTINGS_VIEW).toContain('<select id="theme-select"');
    expect(SETTINGS_VIEW).not.toContain("theme-row");
  });

  it("lists every theme in THEMES by name", () => {
    const picker = SETTINGS_VIEW.slice(SETTINGS_VIEW.indexOf("theme-select"));
    expect(picker).toContain("for (const t of THEMES)");
    expect(picker).toContain('document.createElement("option")');
    expect(picker).toContain("opt.textContent = t.name");
  });

  it("shows the current theme's blurb under the select", () => {
    expect(SETTINGS_VIEW).toContain('id="theme-blurb"');
    expect(SETTINGS_VIEW).toContain("THEMES.find((t) => t.id === theme)?.blurb");
  });

  it("applies the style live on change, no remount", () => {
    const handler = SETTINGS_VIEW.slice(
      SETTINGS_VIEW.indexOf('querySelector<HTMLSelectElement>("#theme-select")'),
    );
    expect(handler).toContain('addEventListener("change"');
    expect(handler).toContain("setTheme(theme)");
    expect(handler).toContain("applyTheme(theme)");
    // Live apply: the change handler re-renders nothing.
    expect(SETTINGS_VIEW).not.toContain("renderThemePicker");
    expect(SETTINGS_VIEW).not.toContain("mountSettingsView(root");
  });

  it("keeps the Booth style heading and paragraph", () => {
    expect(SETTINGS_VIEW).toContain("Booth style");
    expect(SETTINGS_VIEW).toContain("Three looks for the whole booth — same layout, different colors.");
  });

  it("refreshes the bottom Style row on a live switch, no stale style", () => {
    // The export section renders "Style: X" once; the change handler
    // must rewrite it (plus the export JSON and preview) in place.
    const handler = SETTINGS_VIEW.slice(
      SETTINGS_VIEW.indexOf('querySelector<HTMLSelectElement>("#theme-select")'),
    );
    expect(handler).toContain("refreshExportedStyle?.()");
    expect(SETTINGS_VIEW).toContain("refreshExportedStyle = () => {");
    const refresh = SETTINGS_VIEW.slice(
      SETTINGS_VIEW.indexOf("refreshExportedStyle = () => {"),
    );
    expect(refresh.slice(0, 400)).toContain("doc.theme = theme");
    expect(refresh.slice(0, 400)).toContain("styleRow.textContent");
    expect(refresh.slice(0, 400)).toContain("exportPreview.textContent");
  });
});

describe("deck picker native select", () => {
  it("uses a native select like the oracle picker", () => {
    expect(SETTINGS_VIEW).toContain('<select id="settings-deck-select"');
    expect(SETTINGS_VIEW).not.toContain("deck-toggle");
    expect(SETTINGS_VIEW).not.toContain("deck-menu");
    // The Tarot page carries no picker at all.
    expect(TAROT_VIEW).not.toContain("deck-select");
    expect(TAROT_VIEW).not.toContain("deck-toggle");
    expect(TAROT_VIEW).not.toContain("deck-menu");
  });
});

describe("Brassmaster input builder", () => {
  it("includes the question", () => {
    const input = buildBrassmasterInput("Should I take the new job?", false);
    expect(input).toContain("Should I take the new job?");
  });

  it("answers directly in his own voice, in full sentences", () => {
    const input = buildBrassmasterInput("Will it rain?", false);
    expect(input).toContain("directly in your own voice");
    expect(input).toContain("a few full sentences");
    expect(input).toContain("spoken lines only");
  });

  it("carries the no-stage-directions instruction", () => {
    const input = buildBrassmasterInput("Will it rain?", false);
    expect(input).toContain("no stage directions");
    expect(input).toContain("asterisk");
  });

  it("applies the roast preference exactly like the board", () => {
    const normal = buildBrassmasterInput("Will it rain?", false);
    const roast = buildBrassmasterInput("Will it rain?", true);
    expect(normal.startsWith(NORMAL_VOICE)).toBe(true);
    expect(roast.startsWith(ROAST_VOICE)).toBe(true);
    expect(normal).not.toBe(roast);
  });
});

describe("Brassmaster mode", () => {
  it("renders the brassmaster stage and speech panel, no board, orb, or nameplate", () => {
    expect(OUIJA_VIEW).toContain("brassmaster-stage");
    expect(OUIJA_VIEW).not.toContain("brassmaster-nameplate");
    expect(OUIJA_VIEW).not.toContain("brassmaster-medallion");
    expect(OUIJA_VIEW).toContain("The Brassmaster");
    expect(OUIJA_VIEW).toContain("brassmaster-speech");
    expect(STYLE).toContain(".brassmaster-stage");
    expect(STYLE).toContain(".brassmaster-speech");
  });

  it("respects reduced motion in the reveal", () => {
    expect(OUIJA_VIEW).toContain("revealSpeech");
    expect(STYLE).toContain("@media (prefers-reduced-motion: reduce)");
    const speech = OUIJA_VIEW.slice(OUIJA_VIEW.indexOf("async function revealSpeech"));
    expect(speech.slice(0, 900)).toContain("reducedMotion");
  });

  it("cleans the reply through the shared cleaner, never spellable()", () => {
    expect(OUIJA_VIEW).toContain(
      'import { cleanGeneratedText } from "./clean-text"',
    );
    const answer = OUIJA_VIEW.slice(OUIJA_VIEW.indexOf("const answer = isBrassmaster"));
    expect(answer.slice(0, 200)).toContain("cleanGeneratedText(reply.text)");
    expect(answer.slice(0, 200)).toContain("spellable(reply.text)");
  });

  it("displays and saves a stage-direction aside cleaned", () => {
    const raw = "*he strokes his brass beard* Take the job, friend.";
    const cleaned = cleanGeneratedText(raw);
    expect(cleaned).toBe("Take the job, friend.");
    // Saved text is question + cleaned answer, like the other modes.
    expect(OUIJA_VIEW).toContain("text: `${question}\\n→ ${answer}`");
  });

  it("saves under a Brassmaster title", () => {
    expect(OUIJA_VIEW).toContain('"Brassmaster"');
    expect(OUIJA_VIEW).toContain("Brassmaster");
  });

  it("speaks in his register on empty and silent turns", () => {
    expect(OUIJA_VIEW).toContain("Ask the Brassmaster something first.");
    expect(OUIJA_VIEW).toContain("The Brassmaster stayed silent — ask again.");
  });

  it("names the mode in the form and headings", () => {
    expect(OUIJA_VIEW).toContain("Ask the Brassmaster");
    expect(OUIJA_VIEW).toContain("Face to face");
  });

  it("strips the staging from every mode's eyebrow", () => {
    expect(OUIJA_VIEW).toContain('"The board knows and spells"');
    expect(OUIJA_VIEW).toContain('"The mist knows and reveals"');
    expect(OUIJA_VIEW).toContain('"Face to face if you dare"');
    expect(OUIJA_VIEW).not.toContain("the Brassmaster spells");
    expect(OUIJA_VIEW).not.toContain("the Brassmaster reveals");
    expect(OUIJA_VIEW).not.toContain("the Brassmaster himself");
  });

  it("uses the strict ask path under strict mode", () => {
    const submit = OUIJA_VIEW.slice(OUIJA_VIEW.indexOf('addEventListener("submit"'));
    const builder = submit.indexOf("buildBrassmasterInput(question, prefs.roast)");
    const strict = submit.indexOf("await askNanoStrict(input)");
    const fallback = submit.indexOf("await askNano(input, false)");
    expect(builder).toBeGreaterThan(-1);
    // One shared ask gate serves all three modes: the Brassmaster
    // input feeds the same strict/fallback branch as the board.
    expect(strict).toBeGreaterThan(builder);
    expect(fallback).toBeGreaterThan(builder);
  });
});
