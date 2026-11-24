import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MOODS } from "./diary-view";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const DIARY_VIEW = src("diary-view.ts");
const LAYER = src("styles/grimoire-layer.css");
const THEMES = src("styles/themes.css");

describe("Diary mood combobox", () => {
  it("keeps one text box backed by a datalist, no chip wall", () => {
    expect(DIARY_VIEW).toContain('id="d-mood" type="text"');
    expect(DIARY_VIEW).toContain('maxlength="60"');
    expect(DIARY_VIEW).toContain('placeholder="How does today feel?"');
    expect(DIARY_VIEW).toContain('list="d-mood-list"');
    expect(DIARY_VIEW).toContain('<datalist id="d-mood-list"');
    expect(DIARY_VIEW).not.toContain("d-mood-chips");
    expect(DIARY_VIEW).not.toContain("ghost chip");
  });

  it("offers every preset mood as a datalist option", () => {
    expect(MOODS).toEqual([
      "Happy",
      "Calm",
      "Content",
      "Excited",
      "Grateful",
      "Hopeful",
      "Tired",
      "Stressed",
      "Anxious",
      "Sad",
      "Lonely",
      "Irritable",
      "Bored",
      "Angry",
    ]);
    expect(DIARY_VIEW).toContain('querySelector<HTMLDataListElement>("#d-mood-list")');
    expect(DIARY_VIEW).toContain('createElement("option")');
    expect(DIARY_VIEW).toContain("option.value = m");
  });

  it("clears the placeholder on focus and restores it on blur only when empty", () => {
    expect(DIARY_VIEW).toContain('moodInput.addEventListener("focus"');
    expect(DIARY_VIEW).toContain('moodInput.placeholder = ""');
    expect(DIARY_VIEW).toContain('moodInput.addEventListener("blur"');
    expect(DIARY_VIEW).toContain('if (moodInput.value === "")');
    expect(DIARY_VIEW).toContain("moodInput.placeholder = moodPlaceholder");
  });

  it("saves the trimmed input value and keeps the remedy tie-in", () => {
    expect(DIARY_VIEW).toContain("mood: moodInput.value.trim()");
    expect(DIARY_VIEW).toContain("recommendRemedy(`${moodInput.value} ${words}`)");
    expect(DIARY_VIEW).toContain('moodInput.addEventListener("input", updatePick)');
  });

  it("wears the shared brass dropdown treatment", () => {
    const shared = LAYER.slice(LAYER.indexOf("#settings-deck-select,"));
    const sharedBlock = shared.slice(0, shared.indexOf("}"));
    expect(sharedBlock).toContain("#d-mood");
    expect(sharedBlock).toContain("border-radius: 999px");
    expect(LAYER).toContain("#d-mood:hover");
    expect(LAYER).toContain("#d-mood:focus-visible");
    expect(LAYER).toContain("#d-mood::placeholder");
  });

  it("pins the mood box dark-on-gold in classic", () => {
    expect(THEMES).toContain('html[data-theme="classic"] #d-mood {');
    expect(THEMES).toContain('html[data-theme="classic"] #d-mood::placeholder {');
  });

  it("steps the mood box below the shared phone size so the prompt fits", () => {
    // The shared phone guard stays 17px for the selects; only the
    // mood box gets its own smaller phone size (unwrapped input
    // text would otherwise clip the placeholder's tail).
    const guard = LAYER.indexOf("Phone type guard");
    expect(guard).toBeGreaterThan(-1);
    const sharedBlock = LAYER.slice(guard, LAYER.indexOf("}", guard));
    expect(sharedBlock).toContain("font-size: 17px");
    expect(LAYER).toMatch(
      /@media \(max-width: 560px\) \{\s*#d-mood \{\s*font-size: 13px;/,
    );
  });
});
