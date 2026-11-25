/**
 * Elder Futhark rune dataset: all 24 runes with glyph, name,
 * one-line meaning, and keywords. Also the day-draw store: the
 * rune pouch draws one rune plus one crystal (from the crystals
 * dataset) per day, and the daily reading references the draw.
 */
import { CRYSTALS } from "./crystals-herbs";

export interface Rune {
  id: string;
  name: string;
  glyph: string;
  meaning: string;
  keywords: string[];
}

export const RUNES: Rune[] = [
  { id: "fehu", name: "Fehu", glyph: "ᚠ", meaning: "Wealth earned and shared — prosperity flows.", keywords: ["wealth", "money", "prosper", "abundance"] },
  { id: "uruz", name: "Uruz", glyph: "ᚢ", meaning: "Raw strength and stamina — endure.", keywords: ["strength", "health", "endure", "stamina"] },
  { id: "thurisaz", name: "Thurisaz", glyph: "ᚦ", meaning: "A thorn of defense — pause before reacting.", keywords: ["defense", "caution", "pause", "conflict"] },
  { id: "ansuz", name: "Ansuz", glyph: "ᚨ", meaning: "Wisdom spoken aloud — listen for signals.", keywords: ["wisdom", "words", "message", "speak"] },
  { id: "raidho", name: "Raidho", glyph: "ᚱ", meaning: "The road opens — journeys and rhythm.", keywords: ["journey", "travel", "road", "rhythm"] },
  { id: "kenaz", name: "Kenaz", glyph: "ᚲ", meaning: "The torch — clarity, craft, and revelation.", keywords: ["clarity", "light", "craft", "reveal"] },
  { id: "gebo", name: "Gebo", glyph: "ᚷ", meaning: "The gift — generosity given and returned.", keywords: ["gift", "generous", "exchange", "bond"] },
  { id: "wunjo", name: "Wunjo", glyph: "ᚹ", meaning: "Joy and belonging — savor the win.", keywords: ["joy", "happy", "belong", "win"] },
  { id: "hagalaz", name: "Hagalaz", glyph: "ᚺ", meaning: "Hail from the sky — weather the disruption.", keywords: ["disrupt", "storm", "hail", "change"] },
  { id: "nauthiz", name: "Nauthiz", glyph: "ᚾ", meaning: "The need-fire — patience under friction.", keywords: ["patience", "need", "friction", "wait"] },
  { id: "isa", name: "Isa", glyph: "ᛁ", meaning: "Ice — stillness; wait, do not force.", keywords: ["still", "wait", "ice", "pause"] },
  { id: "jera", name: "Jera", glyph: "ᛃ", meaning: "The harvest — patient work pays off.", keywords: ["harvest", "reward", "patience", "cycle"] },
  { id: "eihwaz", name: "Eihwaz", glyph: "ᛇ", meaning: "The yew — bend without breaking.", keywords: ["endure", "flex", "steady", "trust"] },
  { id: "perthro", name: "Perthro", glyph: "ᛈ", meaning: "The dice cup — chance favors the bold.", keywords: ["luck", "chance", "mystery", "fate"] },
  { id: "algiz", name: "Algiz", glyph: "ᛉ", meaning: "The elk-sedge — protection stands with you.", keywords: ["protect", "guard", "safe", "shield"] },
  { id: "sowilo", name: "Sowilo", glyph: "ᛊ", meaning: "The sun — victory, vitality, wholeness.", keywords: ["sun", "victory", "vital", "success"] },
  { id: "tiwaz", name: "Tiwaz", glyph: "ᛏ", meaning: "The warrior's honor — sacrifice for justice.", keywords: ["honor", "justice", "sacrifice", "brave"] },
  { id: "berkana", name: "Berkana", glyph: "ᛒ", meaning: "The birch — growth, renewal, beginnings.", keywords: ["growth", "renew", "begin", "birth"] },
  { id: "ehwaz", name: "Ehwaz", glyph: "ᛖ", meaning: "The horse — trust and forward motion.", keywords: ["trust", "motion", "forward", "loyal"] },
  { id: "mannaz", name: "Mannaz", glyph: "ᛗ", meaning: "The self in community — lean on your people.", keywords: ["community", "people", "self", "help"] },
  { id: "laguz", name: "Laguz", glyph: "ᛚ", meaning: "Water — flow, dreams, and intuition.", keywords: ["flow", "dream", "intuition", "water"] },
  { id: "ingwaz", name: "Ingwaz", glyph: "ᛜ", meaning: "The seed — quiet gestation before bloom.", keywords: ["seed", "gestate", "potential", "wait"] },
  { id: "dagaz", name: "Dagaz", glyph: "ᛞ", meaning: "Daybreak — breakthrough and clarity.", keywords: ["dawn", "breakthrough", "awake", "clarity"] },
  { id: "othala", name: "Othala", glyph: "ᛟ", meaning: "Home and heritage — roots hold you.", keywords: ["home", "family", "roots", "heritage"] },
];

export function runeById(id: string): Rune | null {
  return RUNES.find((r) => r.id === id) ?? null;
}

export interface DayDraw {
  dateISO: string;
  runeId: string;
  crystalId: string;
}

const DRAW_KEY = "brass-booth-rune-draw";

/** Today's stored draw, or null when no draw was cast today. */
export function getDayDraw(dateISO: string): DayDraw | null {
  try {
    const raw = localStorage.getItem(DRAW_KEY);
    if (!raw) return null;
    const draw = JSON.parse(raw) as DayDraw;
    if (draw.dateISO !== dateISO) return null;
    if (!runeById(draw.runeId)) return null;
    if (!CRYSTALS.some((c) => c.id === draw.crystalId)) return null;
    return draw;
  } catch {
    return null;
  }
}

export function saveDayDraw(draw: DayDraw): void {
  try {
    localStorage.setItem(DRAW_KEY, JSON.stringify(draw));
  } catch {
    // ignore
  }
}

export function clearDayDraw(): void {
  try {
    localStorage.removeItem(DRAW_KEY);
  } catch {
    // ignore
  }
}

/**
 * Cast a new day draw: one rune plus one crystal. The random
 * source is injectable so tests stay deterministic. Pure
 * apart from the default Math.random.
 */
export function drawDay(dateISO: string, rand: () => number = Math.random): DayDraw {
  const rune = RUNES[Math.floor(rand() * RUNES.length)];
  const crystal = CRYSTALS[Math.floor(rand() * CRYSTALS.length)];
  return { dateISO, runeId: rune.id, crystalId: crystal.id };
}

/**
 * The rune of a calendar date: a stable pick from the pouch set,
 * deterministic per date (FNV-1a hash of the ISO string) so the
 * calendar shows the same rune on every visit. Pure.
 */
export function runeForDate(dateISO: string): Rune {
  let hash = 0x811c9dc5;
  for (let i = 0; i < dateISO.length; i++) {
    hash ^= dateISO.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return RUNES[(hash >>> 0) % RUNES.length];
}

/** Prompt-ready line so the daily reading can reference the draw. Pure. */
export function drawNote(draw: DayDraw): string {
  const rune = runeById(draw.runeId);
  const crystal = CRYSTALS.find((c) => c.id === draw.crystalId);
  const runePart = rune
    ? `${rune.name} (${rune.glyph}) — ${rune.meaning}`
    : draw.runeId;
  const crystalPart = crystal ? crystal.name : draw.crystalId;
  return `Drawn rune: ${runePart} Drawn crystal: ${crystalPart}.`;
}
