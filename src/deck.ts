/**
 * 78-card tarot deck: metadata + seeded draw.
 * Art paths point at the Rider-Waite set; src/decks.ts re-resolves
 * each card into the selected deck's own asset directory.
 */

export interface Card {
  id: string;
  name: string;
  arcana: "major" | "minor";
  /** Public path to the placeholder art. */
  file: string;
  /** True when the card came out upside down (shadow side). */
  reversed: boolean;
}

const MAJORS: [string, string][] = [
  ["00_Fool.jpg", "The Fool"],
  ["01_Magician.jpg", "The Magician"],
  ["02_High_Priestess.jpg", "The High Priestess"],
  ["03_Empress.jpg", "The Empress"],
  ["04_Emperor.jpg", "The Emperor"],
  ["05_Hierophant.jpg", "The Hierophant"],
  ["06_Lovers.jpg", "The Lovers"],
  ["07_Chariot.jpg", "The Chariot"],
  ["08_Strength.jpg", "Strength"],
  ["09_Hermit.jpg", "The Hermit"],
  ["10_Wheel_of_Fortune.jpg", "Wheel of Fortune"],
  ["11_Justice.jpg", "Justice"],
  ["12_Hanged_Man.jpg", "The Hanged Man"],
  ["13_Death.jpg", "Death"],
  ["14_Temperance.jpg", "Temperance"],
  ["15_Devil.jpg", "The Devil"],
  ["16_Tower.jpg", "The Tower"],
  ["17_Star.jpg", "The Star"],
  ["18_Moon.jpg", "The Moon"],
  ["19_Sun.jpg", "The Sun"],
  ["20_Judgement.jpg", "Judgement"],
  ["21_World.jpg", "The World"],
];

const SUITS: [string, string][] = [
  ["Wands", "Wands"],
  ["Cups", "Cups"],
  ["Swords", "Swords"],
  ["Pents", "Pentacles"],
];

const COURT = ["Page", "Knight", "Queen", "King"];
const PIP_NAMES = [
  "Ace",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
];

function buildDeck(): Card[] {
  const cards: Card[] = MAJORS.map(([file, name], i) => ({
    id: `major-${i}`,
    name,
    arcana: "major" as const,
    file: `/booth/assets/cards-720/${file}`,
    reversed: false,
  }));
  for (const [prefix, suit] of SUITS) {
    for (let n = 1; n <= 14; n++) {
      const rank = n <= 10 ? PIP_NAMES[n - 1] : COURT[n - 11];
      const file = `${prefix}${String(n).padStart(2, "0")}.jpg`;
      cards.push({
        id: `${suit.toLowerCase()}-${n}`,
        name: `${rank} of ${suit}`,
        arcana: "minor",
        file: `/booth/assets/cards-720/${file}`,
        reversed: false,
      });
    }
  }
  return cards;
}

export const DECK: Card[] = buildDeck();

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(state: number): () => number {
  let a = state;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic draw: same seed → same cards AND same reversal
 * states. Each drawn card independently lands reversed 50% of
 * the time, rolled after selection so the card sequence for a
 * seed is unchanged. Fresh objects every call — DECK stays upright.
 */
export function drawCards(seed: string, count = 3): Card[] {
  const rand = mulberry32(hashSeed(seed));
  const pool = [...DECK];
  const drawn: Card[] = [];
  while (drawn.length < count && pool.length > 0) {
    const i = Math.floor(rand() * pool.length);
    drawn.push(pool.splice(i, 1)[0]);
  }
  return drawn.map((c) => ({ ...c, reversed: rand() < 0.5 }));
}

/**
 * Reading label for a card: reversed cards carry their marker so
 * generated text treats them as the shadow side. Pure.
 */
export function cardDisplayName(card: Card): string {
  return card.reversed ? `${card.name} (reversed)` : card.name;
}

/** Unseeded draw for explicit "shuffle & redraw". */
export function drawRandom(count = 3): Card[] {
  return drawCards(`${Date.now()}-${Math.random()}`, count);
}

export const SPREAD_POSITIONS = ["Past", "Present", "Future"];

/**
 * Cloud-bound tarot input: the three card names (reversed cards carry
 * their marker) plus the approved profile when one exists. Lives here
 * — next to the deck it describes — so the entry warm-up and the
 * Tarot view share one prompt builder with no import cycle.
 */
export function buildTarotInput(
  summary: string | null,
  cards: Card[],
  voice: string,
): string {
  const spread = cards
    .map((c, i) => `- ${SPREAD_POSITIONS[i]}: ${cardDisplayName(c)}`)
    .join("\n");
  return (
    voice +
    "Interpret this past/present/future spread in three short per-card " +
    "paragraphs followed by one overall synthesis paragraph (200-300 " +
    "words total, second person, no AI disclaimers).\n\n" +
    `Cards:\n${spread}\n\n` +
    "A card marked (reversed) shows its shadow side: blocked, delayed, " +
    "or turned inward. Read every reversed card as reversed, never as " +
    "upright; read unmarked cards as upright.\n\n" +
    (summary ? `Seeker's approved profile:\n${summary}\n` : "") +
    "\n"
  );
}
