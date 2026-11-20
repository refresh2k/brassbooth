import { describe, expect, it } from "vitest";
import {
  RUNES,
  drawDay,
  drawNote,
  getDayDraw,
  runeById,
  saveDayDraw,
} from "./runes";
import { CRYSTALS } from "./crystals-herbs";

describe("Elder Futhark dataset", () => {
  it("holds all 24 runes with glyphs and meanings", () => {
    expect(RUNES).toHaveLength(24);
    const names = RUNES.map((r) => r.name);
    for (const need of ["Fehu", "Wunjo", "Algiz", "Sowilo", "Dagaz", "Othala"]) {
      expect(names, `missing ${need}`).toContain(need);
    }
    const ids = new Set<string>();
    const glyphs = new Set<string>();
    for (const r of RUNES) {
      expect(ids.has(r.id), `dup ${r.id}`).toBe(false);
      ids.add(r.id);
      expect(r.glyph.trim().length, r.id).toBeGreaterThan(0);
      expect(glyphs.has(r.glyph), `dup glyph ${r.glyph}`).toBe(false);
      glyphs.add(r.glyph);
      expect(r.meaning.trim().length, r.id).toBeGreaterThan(0);
      expect(r.keywords.length, r.id).toBeGreaterThan(0);
    }
  });

  it("runeById round-trips and misses cleanly", () => {
    expect(runeById("fehu")?.glyph).toBe("ᚠ");
    expect(runeById("nope")).toBeNull();
  });
});

describe("day draw", () => {
  it("drawDay picks a rune and a dataset crystal, deterministically with rand", () => {
    const a = drawDay("2026-11-19", () => 0);
    expect(a).toEqual({ dateISO: "2026-11-19", runeId: "fehu", crystalId: CRYSTALS[0].id });
    const b = drawDay("2026-11-19", () => 0.9999);
    expect(b.runeId).toBe(RUNES[RUNES.length - 1].id);
    expect(CRYSTALS.some((c) => c.id === b.crystalId)).toBe(true);
  });

  it("drawNote names the rune and crystal", () => {
    const note = drawNote({ dateISO: "2026-11-19", runeId: "fehu", crystalId: CRYSTALS[0].id });
    expect(note).toContain("Fehu");
    expect(note).toContain("ᚠ");
    expect(note).toContain(CRYSTALS[0].name);
  });

  it("getDayDraw only returns today's valid draw", () => {
    const store = new Map<string, string>();
    const real = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
      configurable: true,
    });
    try {
      expect(getDayDraw("2026-11-19")).toBeNull();
      saveDayDraw({ dateISO: "2026-11-19", runeId: "fehu", crystalId: CRYSTALS[0].id });
      expect(getDayDraw("2026-11-19")?.runeId).toBe("fehu");
      expect(getDayDraw("2026-11-20")).toBeNull();
      saveDayDraw({ dateISO: "2026-11-19", runeId: "bogus", crystalId: CRYSTALS[0].id });
      expect(getDayDraw("2026-11-19")).toBeNull();
    } finally {
      Object.defineProperty(globalThis, "localStorage", { value: real, configurable: true });
    }
  });
});
