import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const TAROT_VIEW = src("tarot-view.ts");

describe("tarot reading voice", () => {
  it("the reading panel carries a TTS slot", () => {
    const panel = TAROT_VIEW.slice(
      TAROT_VIEW.indexOf('id="tarot-reading"'),
      TAROT_VIEW.indexOf("</section>", TAROT_VIEW.indexOf('id="tarot-reading"')),
    );
    expect(panel).toContain('<div id="tts-slot"></div>');
  });

  it("mounts the shared voice control speaking the current reading", () => {
    expect(TAROT_VIEW).toContain(
      'import { mountTtsControl } from "./tts-control"',
    );
    expect(TAROT_VIEW).toContain("mountTtsControl(");
    expect(TAROT_VIEW).toContain("getText: () => lastReading");
  });

  it("a fresh interpretation speaks once it lands", () => {
    const interp = TAROT_VIEW.slice(TAROT_VIEW.indexOf("async function interpret("));
    const body = interp.slice(0, interp.indexOf("if (restoring) {"));
    expect(body).toContain("tarotText.textContent = cleanGeneratedText(reading.text);");
    expect(body).toContain("lastReading = cleanGeneratedText(reading.text);");
    expect(body).toContain("tts.speak(lastReading);");
  });

  it("a restored reading speaks with no regeneration", () => {
    const restoring = TAROT_VIEW.slice(TAROT_VIEW.indexOf("if (restoring) {"));
    const stored = restoring.slice(
      restoring.indexOf("if (storedReading) {"),
      restoring.indexOf("} else if (revealed.size"),
    );
    expect(stored).toContain("tarotText.textContent = storedReading.text");
    expect(stored).toContain("lastReading = storedReading.text;");
    expect(stored).toContain("speakAfterSettle(lastReading);");
    expect(stored).not.toContain("interpret(");
    expect(stored).not.toContain("cloudGenerate");
  });

  it("a warmed pickup speaks with no second cloud call", () => {
    const restoring = TAROT_VIEW.slice(TAROT_VIEW.indexOf("if (restoring) {"));
    const pickup = restoring.slice(restoring.indexOf("void (async () => {"));
    expect(pickup).toContain("tarotText.textContent = warmed.reading.text");
    expect(pickup).toContain("lastReading = warmed.reading.text;");
    expect(pickup).toContain("speakAfterSettle(lastReading);");
    const beforeRetry = pickup.slice(0, pickup.indexOf("void interpret();"));
    expect(beforeRetry).not.toContain("cloudGenerate");
  });

  it("mount-time speech waits out departed views' teardown", () => {
    // Every TTS control stops the shared audio element when its view
    // unmounts (500 ms tick): a reading that speaks in the first beat
    // after a route change would be cut off mid-syllable.
    const helper = TAROT_VIEW.slice(TAROT_VIEW.indexOf("function speakAfterSettle"));
    expect(helper.slice(0, 600)).toContain("window.setTimeout");
    expect(helper.slice(0, 600)).toContain("root.isConnected");
    expect(helper.slice(0, 600)).toContain("tts.speak(text)");
  });

  it("muting or replaying from the control speaks the shown reading", () => {
    // The control's getText closes over the same slot every display
    // path fills, so unmute/replay always voice the text on the plate.
    const mount = TAROT_VIEW.slice(TAROT_VIEW.indexOf("mountTtsControl("));
    expect(mount.slice(0, 200)).toContain("getText: () => lastReading");
  });
});
