import { describe, expect, it } from "vitest";
import {
  CRYSTALS,
  HERBS,
  REMEDIES,
  isRoughReading,
  recommendRemedy,
  remedyById,
  suggestionLine,
} from "./crystals-herbs";

describe("crystals & herbs dataset", () => {
  it("covers the required starter set", () => {
    const names = REMEDIES.map((r) => r.name);
    for (const need of [
      "Amethyst",
      "Rose Quartz",
      "Clear Quartz",
      "Black Tourmaline",
      "Citrine",
      "Tiger's Eye",
      "Lapis Lazuli",
      "Moonstone",
      "Sage",
      "Lavender",
      "Chamomile",
      "Rosemary",
      "Mint",
      "Mugwort",
    ]) {
      expect(names, `missing ${need}`).toContain(need);
    }
    expect(CRYSTALS.length).toBeGreaterThanOrEqual(8);
    expect(HERBS.length).toBeGreaterThanOrEqual(6);
  });

  it("gives every entry situations, uses, how-to, and keywords", () => {
    const ids = new Set<string>();
    for (const r of REMEDIES) {
      expect(r.id, "unique id").not.toBe("");
      expect(ids.has(r.id), `dup ${r.id}`).toBe(false);
      ids.add(r.id);
      expect(r.name.trim().length, r.id).toBeGreaterThan(0);
      expect(r.situations.length, r.id).toBeGreaterThan(0);
      expect(r.uses.length, r.id).toBeGreaterThan(0);
      expect(r.howTo.trim().length, r.id).toBeGreaterThan(0);
      expect(r.keywords.length, r.id).toBeGreaterThan(0);
      for (const k of r.keywords) {
        expect(k, r.id).toBe(k.toLowerCase());
      }
    }
  });

  it("keeps tea notes on herbs only — crystals carry none", () => {
    for (const c of CRYSTALS) {
      expect(c.teaNote, c.id).toBeUndefined();
    }
    for (const h of HERBS) {
      expect(h.teaNote, h.id).toBeTruthy();
    }
  });

  it("gives every entry a ritual: steps, breathing, mindfulness", () => {
    for (const r of REMEDIES) {
      expect(r.ritual.steps.length, `${r.id} steps`).toBeGreaterThanOrEqual(3);
      for (const s of r.ritual.steps) {
        expect(s.trim().length, `${r.id} step`).toBeGreaterThan(0);
      }
      expect(r.ritual.breathing.trim().length, `${r.id} breathing`).toBeGreaterThan(0);
      expect(r.ritual.mindfulness.trim().length, `${r.id} mindfulness`).toBeGreaterThan(0);
    }
  });

  it("remedyById round-trips and misses cleanly", () => {
    expect(remedyById("amethyst")?.name).toBe("Amethyst");
    expect(remedyById("nope")).toBeNull();
  });
});

describe("recommendRemedy (the shared helper)", () => {
  it("picks by situation keywords", () => {
    expect(recommendRemedy("a sensitive phone call with a difficult person").id).toBe(
      "black-tourmaline",
    );
    expect(recommendRemedy("I cannot sleep, nightmares again").kind).toBeDefined();
    expect(recommendRemedy("job interview, need courage").id).toBe("tigers-eye");
    expect(recommendRemedy("dream work and tarot tonight").id).toBe("mugwort");
  });

  it("is deterministic, including the empty-query fallback", () => {
    expect(recommendRemedy("zzz-no-match-zzz").id).toBe(
      recommendRemedy("zzz-no-match-zzz").id,
    );
    expect(recommendRemedy("").id).toBe(recommendRemedy("").id);
  });

  it("suggestionLine names the remedy and its use", () => {
    const line = suggestionLine(remedyById("lavender")!);
    expect(line).toContain("Lavender");
    expect(line).toContain("herb");
  });
});

describe("isRoughReading", () => {
  it("flags rough days and passes gentle ones", () => {
    expect(isRoughReading("A rough, heavy day full of tension and doubt.")).toBe(true);
    expect(isRoughReading("Anxious and overwhelmed by conflict.")).toBe(true);
    expect(isRoughReading("A bright day of joy, ease, and golden success.")).toBe(false);
    expect(isRoughReading("")).toBe(false);
  });
});
