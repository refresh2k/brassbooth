/**
 * Tarot one-line meanings: one simple line per card, keyed by the
 * card id from src/deck.ts (major-0..21, wands/cups/swords/
 * pentacles 1..14). Shown under each revealed card in place of
 * the repeated name; no full reading here.
 */
import type { Card } from "../deck";

export const TAROT_MEANINGS: Record<string, string> = {
  // Major arcana.
  "major-0": "New beginnings — take the leap.",
  "major-1": "You have everything you need.",
  "major-2": "Trust your intuition, not the noise.",
  "major-3": "Nurture something and watch it grow.",
  "major-4": "Structure and discipline win the day.",
  "major-5": "Tradition has an answer worth hearing.",
  "major-6": "A choice of the heart is before you.",
  "major-7": "Drive forward — victory through will.",
  "major-8": "Gentle persistence tames the wild.",
  "major-9": "Step back and seek the quiet answer.",
  "major-10": "Fortune turns — ride the change.",
  "major-11": "Truth and fairness decide it.",
  "major-12": "Pause and see it upside down.",
  "major-13": "An ending clearing the way for rebirth.",
  "major-14": "Balance and patience heal all.",
  "major-15": "Name the chain and it loosens.",
  "major-16": "Sudden change clears false ground.",
  "major-17": "Hope is justified — keep going.",
  "major-18": "Not all is as it seems — go slow.",
  "major-19": "Joy and success shine on you.",
  "major-20": "Rise up and answer the call.",
  "major-21": "Completion — celebrate the whole.",
  // Wands.
  "wands-1": "A spark of inspiration ignites.",
  "wands-2": "Plan before you roam.",
  "wands-3": "Your ships are coming in.",
  "wands-4": "Celebrate a happy milestone.",
  "wands-5": "Friendly rivalry sharpens you.",
  "wands-6": "Victory and recognition arrive.",
  "wands-7": "Hold your ground — you are ahead.",
  "wands-8": "Swift news and fast movement.",
  "wands-9": "Last push — do not quit now.",
  "wands-10": "Too many sticks — set some down.",
  "wands-11": "Curious news sparks adventure.",
  "wands-12": "Charge ahead with bold energy.",
  "wands-13": "Warm confidence draws others in.",
  "wands-14": "Lead with vision and daring.",
  // Cups.
  "cups-1": "New love or deep feeling flows.",
  "cups-2": "A bond of mutual respect forms.",
  "cups-3": "Friendship calls for a toast.",
  "cups-4": "Look up — an offer waits.",
  "cups-5": "Grieve, then turn to what is left.",
  "cups-6": "Sweet memories guide you home.",
  "cups-7": "Too many options — pick one.",
  "cups-8": "Walk away toward deeper waters.",
  "cups-9": "A wish comes true — savor it.",
  "cups-10": "Happy family, lasting contentment.",
  "cups-11": "A tender message or a crush.",
  "cups-12": "Romance rides in — follow your heart.",
  "cups-13": "Compassion first, for you too.",
  "cups-14": "Calm mastery over stormy feelings.",
  // Swords.
  "swords-1": "A clear truth cuts through.",
  "swords-2": "Stalemate — decide or stay stuck.",
  "swords-3": "Heartache now, healing later.",
  "swords-4": "Rest and recover before battle.",
  "swords-5": "Winning ugly still costs you.",
  "swords-6": "Calmer waters lie ahead.",
  "swords-7": "Strategy over show — move quietly.",
  "swords-8": "The trap is mostly in your mind.",
  "swords-9": "Nighttime worries shrink by daylight.",
  "swords-10": "Rock bottom — the only way is up.",
  "swords-11": "Watch, learn, ask sharp questions.",
  "swords-12": "Charge in, but mind the edges.",
  "swords-13": "Honest words, clear boundaries.",
  "swords-14": "Think straight and judge fairly.",
  // Pentacles.
  "pentacles-1": "A golden opportunity takes root.",
  "pentacles-2": "Juggle lightly — keep balance.",
  "pentacles-3": "Craftsmanship earns its praise.",
  "pentacles-4": "Hold, but do not clutch too tight.",
  "pentacles-5": "Hard times — ask for help.",
  "pentacles-6": "Give and receive with grace.",
  "pentacles-7": "Pause and review your harvest.",
  "pentacles-8": "Skill grows through steady work.",
  "pentacles-9": "Enjoy the fruits you have earned.",
  "pentacles-10": "Legacy wealth and family steadiness.",
  "pentacles-11": "Study the practical path forward.",
  "pentacles-12": "Slow, steady, unstoppable progress.",
  "pentacles-13": "Nurture home, work, and body.",
  "pentacles-14": "Prosperity through patient mastery.",
};

/**
 * Shadow-side one-liners for reversed cards, same keys as
 * TAROT_MEANINGS. A reversed card is read as its shadow side,
 * never as the upright line.
 */
export const TAROT_MEANINGS_REVERSED: Record<string, string> = {
  // Major arcana.
  "major-0": "A reckless leap — look before you jump.",
  "major-1": "Scattered tools — focus your power.",
  "major-2": "You are ignoring your inner voice.",
  "major-3": "Smothering care — give it space.",
  "major-4": "Rigid control is strangling progress.",
  "major-5": "Empty rules — find your own way.",
  "major-6": "A bond out of balance — realign.",
  "major-7": "Pulled apart — rein in the horses.",
  "major-8": "Raw force will backfire — soften.",
  "major-9": "Isolation has become hiding.",
  "major-10": "Bad luck streak — hold on tight.",
  "major-11": "An unfair outcome needs challenging.",
  "major-12": "Stalling too long — act now.",
  "major-13": "Clinging to what must end.",
  "major-14": "Out of balance — slow down.",
  "major-15": "Breaking free — keep pulling away.",
  "major-16": "Resisting change that must come.",
  "major-17": "Hope dimmed — rest and refill.",
  "major-18": "Fears melting — the truth surfaces.",
  "major-19": "Clouded joy — gloom will pass.",
  "major-20": "Self-doubt drowns the call.",
  "major-21": "Loose ends block the finish.",
  // Wands.
  "wands-1": "A false start — wait for the spark.",
  "wands-2": "Fear of the unknown stalls you.",
  "wands-3": "Delays — your ships are late.",
  "wands-4": "Shaky ground under the party.",
  "wands-5": "Petty squabbles waste energy.",
  "wands-6": "Hollow praise — earn the real win.",
  "wands-7": "Overwhelmed — pick your battles.",
  "wands-8": "Mixed signals — slow the rush.",
  "wands-9": "Burnout — rest before you break.",
  "wands-10": "Dropping heavy burdens at last.",
  "wands-11": "Restless energy, no direction.",
  "wands-12": "Reckless haste courts disaster.",
  "wands-13": "Jealousy dims your warmth.",
  "wands-14": "A bully, not a leader — step back.",
  // Cups.
  "cups-1": "Blocked feelings need release.",
  "cups-2": "A bond strained — talk it out.",
  "cups-3": "Gossip poisons the circle.",
  "cups-4": "Missed chances pile up.",
  "cups-5": "Stuck in grief — look up.",
  "cups-6": "Lost in the past — come back.",
  "cups-7": "Fantasies fade — face reality.",
  "cups-8": "Afraid to leave — staying stuck.",
  "cups-9": "Wishes ring hollow — want less.",
  "cups-10": "Family friction needs mending.",
  "cups-11": "Moody messages — read twice.",
  "cups-12": "A charmer with empty promises.",
  "cups-13": "Drained dry — refill your cup.",
  "cups-14": "Feelings rule you — steady yourself.",
  // Swords.
  "swords-1": "Confusion clouds the truth.",
  "swords-2": "Forced choice — pick a side.",
  "swords-3": "Old wounds reopen — heal deeper.",
  "swords-4": "Restless — real rest still waits.",
  "swords-5": "Hollow victory — count the cost.",
  "swords-6": "Rough passage — baggage slows you.",
  "swords-7": "Sneaking exposed — come clean.",
  "swords-8": "The cage opens — walk out.",
  "swords-9": "Sleepless nights linger on.",
  "swords-10": "The worst passes — rise slowly.",
  "swords-11": "Snooping and spiteful gossip.",
  "swords-12": "Hasty words cut the wrong way.",
  "swords-13": "Cold words wound — soften them.",
  "swords-14": "Biased judgment — check yourself.",
  // Pentacles.
  "pentacles-1": "A missed chance — regroup.",
  "pentacles-2": "Dropping balls — simplify.",
  "pentacles-3": "Sloppy work earns no praise.",
  "pentacles-4": "Clutching too tight — let go.",
  "pentacles-5": "Relief comes — accept the help.",
  "pentacles-6": "Strings attached — give freely.",
  "pentacles-7": "Impatience spoils the harvest.",
  "pentacles-8": "Drudgery without progress.",
  "pentacles-9": "Gains at risk — guard them.",
  "pentacles-10": "Family money causes friction.",
  "pentacles-11": "Cutting corners — study harder.",
  "pentacles-12": "Stuck in a rut — change pace.",
  "pentacles-13": "Neglected home, work, or health.",
  "pentacles-14": "Greed poisons true prosperity.",
};

/**
 * One-line meaning for a card: the shadow-side line when
 * reversed, the upright line otherwise. Falls back to the
 * name. Pure.
 */
export function tarotMeaning(card: Card): string {
  if (card.reversed) {
    return (
      TAROT_MEANINGS_REVERSED[card.id] ?? TAROT_MEANINGS[card.id] ?? card.name
    );
  }
  return TAROT_MEANINGS[card.id] ?? card.name;
}
