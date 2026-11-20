/**
 * Crystals & herbs reference dataset: a starter set of common
 * crystals and herbs, each with what it is for (situations), how
 * to use it (desk, tea, pouch, bath), and a tea note where
 * relevant. Sara reviews the content later.
 *
 * ONE shared recommendation helper lives here: recommendRemedy()
 * picks from this dataset by situation keywords, and every
 * tie-in (rough readings, daily suggestion, diary) uses it.
 */

export type RemedyKind = "crystal" | "herb";

export interface Remedy {
  id: string;
  kind: RemedyKind;
  name: string;
  /** What it is for: human-readable situations. */
  situations: string[];
  /** Lowercase keyword fragments matched against free text. */
  keywords: string[];
  /** How to use it. */
  uses: string[];
  /** One-line how-to. */
  howTo: string;
  /** Tea safety note; crystals are never for tea. */
  teaNote?: string;
}

export const REMEDIES: Remedy[] = [
  // Crystals.
  {
    id: "amethyst",
    kind: "crystal",
    name: "Amethyst",
    situations: ["restless sleep", "racing thoughts", "need for calm", "nightmares"],
    keywords: ["sleep", "insomnia", "nightmare", "calm", "racing", "anxiet", "anxious", "worry", "restless", "peace", "meditat"],
    uses: ["desk", "pouch", "bath", "bedside"],
    howTo: "Keep it on the bedside table or under the pillow for quieter nights.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  {
    id: "rose-quartz",
    kind: "crystal",
    name: "Rose Quartz",
    situations: ["heartache", "self-criticism", "tender conversations", "loneliness"],
    keywords: ["heart", "love", "lonely", "breakup", "tender", "kindness", "self", "relationship", "forgive", "gentle"],
    uses: ["desk", "pouch", "bath"],
    howTo: "Carry it in a pocket or hold it during a tender conversation.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  {
    id: "clear-quartz",
    kind: "crystal",
    name: "Clear Quartz",
    situations: ["foggy thinking", "big decisions", "low energy", "fresh starts"],
    keywords: ["focus", "clarity", "decision", "fog", "energy", "fresh", "start", "confus", "clear", "stuck"],
    uses: ["desk", "pouch"],
    howTo: "Set it beside your work where the light catches it while you think.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  {
    id: "black-tourmaline",
    kind: "crystal",
    name: "Black Tourmaline",
    situations: ["difficult people", "sensitive phone call", "boundary-setting", "heavy rooms"],
    keywords: ["boundary", "boundaries", "protect", "difficult", "toxic", "call", "confront", "negative", "drain", "shield", "phone"],
    uses: ["desk", "pouch"],
    howTo: "Put it between you and the door — or in your pocket before the hard call.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  {
    id: "citrine",
    kind: "crystal",
    name: "Citrine",
    situations: ["low mood", "money worries", "creative blocks", "dull days"],
    keywords: ["mood", "money", "abundance", "creative", "block", "joy", "dull", "gloom", "prosper", "success", "low"],
    uses: ["desk", "pouch"],
    howTo: "Keep it where you handle money or make things — desk or till.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  {
    id: "tigers-eye",
    kind: "crystal",
    name: "Tiger's Eye",
    situations: ["job interviews", "stage fright", "need for courage", "shaky confidence"],
    keywords: ["courage", "interview", "confidence", "brave", "fear", "nervous", "stage", "present", "bold", "ground"],
    uses: ["desk", "pouch"],
    howTo: "Hold it in your palm before you walk in; pocket it during.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  {
    id: "lapis-lazuli",
    kind: "crystal",
    name: "Lapis Lazuli",
    situations: ["hard truths to tell", "studying", "public speaking", "finding words"],
    keywords: ["truth", "speak", "speech", "words", "study", "exam", "learn", "honest", "voice", "wisdom"],
    uses: ["desk", "pouch"],
    howTo: "Wear or hold it when the words matter — speeches, exams, honest talks.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  {
    id: "moonstone",
    kind: "crystal",
    name: "Moonstone",
    situations: ["big changes", "travel nerves", "new chapters", "emotional tides"],
    keywords: ["change", "travel", "journey", "new", "transition", "emotional", "tide", "intuition", "beginning"],
    uses: ["pouch", "bath", "bedside"],
    howTo: "Carry it through transitions — first days, trips, new chapters.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  {
    id: "selenite",
    kind: "crystal",
    name: "Selenite",
    situations: ["cluttered mind", "stale rooms", "need to reset", "after arguments"],
    keywords: ["reset", "cleanse", "clutter", "stale", "argument", "fight", "space", "clearing", "fresh"],
    uses: ["desk"],
    howTo: "Rest it by the door of a room that needs clearing out.",
    teaNote: "Not for tea — it dissolves in water; keep it dry.",
  },
  {
    id: "hematite",
    kind: "crystal",
    name: "Hematite",
    situations: ["scattered thoughts", "overwhelm", "need to ground", "busy days"],
    keywords: ["ground", "overwhelm", "scatter", "busy", "panic", "steady", "feet", "chaos", "calm down"],
    uses: ["desk", "pouch"],
    howTo: "Roll it between your palms when the day spins too fast.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  {
    id: "carnelian",
    kind: "crystal",
    name: "Carnelian",
    situations: ["procrastination", "creative drought", "low drive", "cold mornings"],
    keywords: ["motivat", "procrastinat", "drive", "lazy", "action", "creative", "passion", "warmth", "go"],
    uses: ["desk", "pouch"],
    howTo: "Keep it by the kettle — touch it before starting the avoided task.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  {
    id: "green-aventurine",
    kind: "crystal",
    name: "Green Aventurine",
    situations: ["gambling on luck", "first attempts", "garden work", "general unease"],
    keywords: ["luck", "chance", "gamble", "garden", "unease", "opportunity", "risk", "hope", "calm"],
    uses: ["pouch", "desk"],
    howTo: "Pocket it when trying something for the first time.",
    teaNote: "Not for tea — admire it, don't steep it.",
  },
  // Herbs.
  {
    id: "sage",
    kind: "herb",
    name: "Sage",
    situations: ["stale rooms", "before rituals", "need to reset", "after guests leave"],
    keywords: ["cleanse", "smoke", "reset", "stale", "space", "ritual", "clearing", "sage", "guests"],
    uses: ["pouch", "smoke bundle"],
    howTo: "Burn a small bundle with a window cracked, or keep dried leaves in a pouch.",
    teaNote: "Culinary sage tea is strong — a pinch per cup, and skip it if pregnant.",
  },
  {
    id: "lavender",
    kind: "herb",
    name: "Lavender",
    situations: ["restless sleep", "tense evenings", "headaches of the worried kind", "bath rituals"],
    keywords: ["sleep", "insomnia", "tense", "tension", "headache", "bath", "evening", "relax", "calm", "bed"],
    uses: ["tea", "pouch", "bath"],
    howTo: "A sachet under the pillow, or a handful in a hot bath.",
    teaNote: "Lovely as tea — half a teaspoon per cup; too much turns soapy.",
  },
  {
    id: "chamomile",
    kind: "herb",
    name: "Chamomile",
    situations: ["jangled nerves", "upset stomach", "bedtime", "irritability"],
    keywords: ["nerve", "nervous", "stomach", "bedtime", "irritab", "cranky", "sleep", "calm", "soothe"],
    uses: ["tea", "bath"],
    howTo: "Brew a cup an hour before bed; breathe the steam first.",
    teaNote: "The classic bedtime tea — avoid with ragweed allergies.",
  },
  {
    id: "rosemary",
    kind: "herb",
    name: "Rosemary",
    situations: ["forgetfulness", "study sessions", "low focus", "cooking magic"],
    keywords: ["memory", "forget", "study", "focus", "remember", "exam", "concentrat", "mind"],
    uses: ["desk", "tea", "pouch"],
    howTo: "A sprig on the desk while studying; crushed leaves wake a room up.",
    teaNote: "Fine as a light tea — one small sprig per cup; go easy if pregnant.",
  },
  {
    id: "mint",
    kind: "herb",
    name: "Mint",
    situations: ["sluggish afternoons", "heavy meals", "foggy head", "hot days"],
    keywords: ["sluggish", "tired", "afternoon", "digestion", "meal", "fog", "head", "hot", "refresh", "wake"],
    uses: ["tea", "desk"],
    howTo: "Fresh leaves in cold water on the desk; hot tea after heavy meals.",
    teaNote: "Excellent tea, hot or iced — avoid before bed if it perks you up.",
  },
  {
    id: "mugwort",
    kind: "herb",
    name: "Mugwort",
    situations: ["dream work", "divination nights", "tarot evenings", "thin-veil moods"],
    keywords: ["dream", "divinat", "tarot", "psychic", "vision", "veil", "oracle", "moon", "ritual"],
    uses: ["tea", "pouch", "bath"],
    howTo: "A dream pillow of dried mugwort, or tea on a divination night.",
    teaNote: "Bitter dream tea — small amounts only; skip it if pregnant.",
  },
  {
    id: "lemon-balm",
    kind: "herb",
    name: "Lemon Balm",
    situations: ["restlessness", "gloomy moods", "overthinking", "sunless days"],
    keywords: ["restless", "gloom", "overthink", "sad", "uplift", "cheer", "mood", "anxiet", "calm"],
    uses: ["tea", "desk"],
    howTo: "Bruise fresh leaves for tea; the lemon scent alone lifts a desk.",
    teaNote: "Bright, gentle tea — safe for most, daily if you like.",
  },
  {
    id: "rose",
    kind: "herb",
    name: "Rose",
    situations: ["heartache", "self-kindness", "baths of comfort", "love letters"],
    keywords: ["heart", "love", "grief", "kindness", "self", "comfort", "bath", "rose", "tender", "breakup"],
    uses: ["tea", "bath", "pouch"],
    howTo: "Petals in the bath, or buds brewed gentle and pink.",
    teaNote: "Food-safe buds and petals only — lovely with honey.",
  },
];

export const CRYSTALS: Remedy[] = REMEDIES.filter((r) => r.kind === "crystal");
export const HERBS: Remedy[] = REMEDIES.filter((r) => r.kind === "herb");

export function remedyById(id: string): Remedy | null {
  return REMEDIES.find((r) => r.id === id) ?? null;
}

/** Substrings that mark a reading as a rough one (bad day → recommendation). */
const ROUGH_MARKS = [
  "rough",
  "hard",
  "difficult",
  "challeng",
  "heavy",
  "tough",
  "struggl",
  "grief",
  "loss",
  "anxiet",
  "anxious",
  "stress",
  "worry",
  "worrie",
  "sorrow",
  "pain",
  "fear",
  "anger",
  "angry",
  "bad day",
  "obstacle",
  "conflict",
  "tension",
  "doubt",
  "lonel",
  "sad",
  "griev",
  "heartach",
  "overwhelm",
];

/** True when the reading text sounds like a rough one. Pure. */
export function isRoughReading(text: string): boolean {
  const hay = text.toLowerCase();
  return ROUGH_MARKS.some((m) => hay.includes(m));
}

function hashQuery(query: string): number {
  let h = 0;
  for (const ch of query) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * THE shared recommendation helper: pick one remedy from the
 * dataset by situation keywords. Scores keyword substring hits
 * against the query (ties break by dataset order); with no hits
 * or an empty query it falls back deterministically so the same
 * text always gets the same suggestion. Pure.
 */
export function recommendRemedy(query: string): Remedy {
  const q = query.toLowerCase().trim();
  let best: Remedy | null = null;
  let bestScore = 0;
  if (q !== "") {
    for (const r of REMEDIES) {
      let score = 0;
      for (const k of r.keywords) {
        if (q.includes(k)) score += k.length;
      }
      if (r.name.toLowerCase().split(" ").some((w) => q.includes(w))) score += 4;
      if (score > bestScore) {
        bestScore = score;
        best = r;
      }
    }
  }
  if (best) return best;
  return REMEDIES[hashQuery(q) % REMEDIES.length];
}

/** One-line suggestion for embedding under readings and diary entries. Pure. */
export function suggestionLine(remedy: Remedy): string {
  return `${remedy.name} (${remedy.kind}) — ${remedy.howTo}`;
}
