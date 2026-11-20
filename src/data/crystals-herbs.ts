/**
 * Crystals & herbs reference dataset: a starter set of common
 * crystals and herbs, each with what it is for (situations), how
 * to use it (desk, tea, pouch, bath), a step-by-step ritual, and
 * a tea note where relevant (herbs only — crystals never go in
 * tea, so they carry no tea note). Sara reviews the content later.
 *
 * ONE shared recommendation helper lives here: recommendRemedy()
 * picks from this dataset by situation keywords, and every
 * tie-in (rough readings, daily suggestion, diary) uses it.
 */

export type RemedyKind = "crystal" | "herb";

/**
 * A small ritual for one remedy: ordered steps (what to DO —
 * hold it, rub it, say the words), plus the breathing technique
 * and mindfulness practice woven through it. Sara reviews this.
 */
export interface Ritual {
  /** Step-by-step instructions, in order. */
  steps: string[];
  /** Breathing technique, part of the ritual. */
  breathing: string;
  /** Mindfulness practice, part of the ritual. */
  mindfulness: string;
}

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
  /** Step-by-step ritual with breathing + mindfulness. */
  ritual: Ritual;
  /** Tea safety note; herbs only. */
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
    ritual: {
      steps: [
        "Set the amethyst on your bedside table and dim the lights.",
        "Lie down and rest the stone on your forehead for one slow minute.",
        "Lift it off, rub it three times with your fingertip, and say aloud: “Rest now — my thoughts can wait until morning.”",
        "Slip it under your pillow and do not pick up your phone again tonight.",
      ],
      breathing: "4-7-8 breath: in through the nose for 4, hold for 7, out through the mouth for 8. Four rounds.",
      mindfulness: "Body scan from toes to crown: name each part silently as it softens, and let the stone's coolness be the last thing you notice.",
    },
  },
  {
    id: "rose-quartz",
    kind: "crystal",
    name: "Rose Quartz",
    situations: ["heartache", "self-criticism", "tender conversations", "loneliness"],
    keywords: ["heart", "love", "lonely", "breakup", "tender", "kindness", "self", "relationship", "forgive", "gentle"],
    uses: ["desk", "pouch", "bath"],
    howTo: "Carry it in a pocket or hold it during a tender conversation.",
    ritual: {
      steps: [
        "Cup the rose quartz in both hands and press it lightly over your heart.",
        "Rub it three times clockwise with your thumb and say aloud: “I am worthy of gentle love, starting with my own.”",
        "Write one kind sentence to yourself on paper and set the stone on top of it.",
        "Carry the stone in your pocket for the rest of the day; re-read the sentence at bedtime.",
      ],
      breathing: "Heart breath: hand on heart, in for 4, out for 6, feeling the chest rise and soften. Six rounds.",
      mindfulness: "Name three kindnesses you have received lately — small ones count — and picture the giver's face for each.",
    },
  },
  {
    id: "clear-quartz",
    kind: "crystal",
    name: "Clear Quartz",
    situations: ["foggy thinking", "big decisions", "low energy", "fresh starts"],
    keywords: ["focus", "clarity", "decision", "fog", "energy", "fresh", "start", "confus", "clear", "stuck"],
    uses: ["desk", "pouch"],
    howTo: "Set it beside your work where the light catches it while you think.",
    ritual: {
      steps: [
        "Set the clear quartz where daylight or lamplight catches it, beside your work.",
        "Hold it up to the light, turn it slowly, and rub it three times with your finger.",
        "Say aloud: “Clear mind, clear path — show me the next true step.”",
        "Place it pointing at your work like a compass needle and begin the task within one minute.",
      ],
      breathing: "Box breath: in 4, hold 4, out 4, hold 4. Four rounds, eyes on the stone's brightest facet.",
      mindfulness: "One-minute single-tasking: pick the single next action, say it aloud, and let every other thought pass like weather.",
    },
  },
  {
    id: "black-tourmaline",
    kind: "crystal",
    name: "Black Tourmaline",
    situations: ["difficult people", "sensitive phone call", "boundary-setting", "heavy rooms"],
    keywords: ["boundary", "boundaries", "protect", "difficult", "toxic", "call", "confront", "negative", "drain", "shield", "phone"],
    uses: ["desk", "pouch"],
    howTo: "Put it between you and the door — or in your pocket before the hard call.",
    ritual: {
      steps: [
        "Stand in the doorway (or sit at your desk) and set the tourmaline between you and the difficult person or phone.",
        "Rub it three times with your finger and say aloud: “Only kindness crosses this line.”",
        "Draw an imaginary line on the floor with your foot, from the stone outward.",
        "Pocket the stone before the conversation; touch it once whenever you need to hold your ground.",
      ],
      breathing: "Grounding exhale: in through the nose for 4, out through the mouth for 8, shoulders dropping on each exhale. Five rounds.",
      mindfulness: "5-4-3-2-1 senses: name 5 things you see, 4 you hear, 3 you feel, 2 you smell, 1 you taste — you are here, you are steady.",
    },
  },
  {
    id: "citrine",
    kind: "crystal",
    name: "Citrine",
    situations: ["low mood", "money worries", "creative blocks", "dull days"],
    keywords: ["mood", "money", "abundance", "creative", "block", "joy", "dull", "gloom", "prosper", "success", "low"],
    uses: ["desk", "pouch"],
    howTo: "Keep it where you handle money or make things — desk or till.",
    ritual: {
      steps: [
        "Hold the citrine in sunlight or warm lamplight for one full minute.",
        "Rub it three times with your finger and say aloud: “Good work finds good reward.”",
        "Set it where you handle money or make things — desk, till, or craft table.",
        "Do ten minutes of the earning or making work right now, with the stone in sight.",
      ],
      breathing: "Energizing breath: three short sniffing inhales through the nose, then one long slow exhale. Four rounds.",
      mindfulness: "Gratitude for one earned thing: hold a bill, coin, or finished piece of work and trace exactly how your effort made it.",
    },
  },
  {
    id: "tigers-eye",
    kind: "crystal",
    name: "Tiger's Eye",
    situations: ["job interviews", "stage fright", "need for courage", "shaky confidence"],
    keywords: ["courage", "interview", "confidence", "brave", "fear", "nervous", "stage", "present", "bold", "ground"],
    uses: ["desk", "pouch"],
    howTo: "Hold it in your palm before you walk in; pocket it during.",
    ritual: {
      steps: [
        "Before you walk in, close your fist around the tiger's eye, squeeze hard, then release — three times.",
        "Rub it three times with your thumb and say aloud: “Steady feet, brave heart.”",
        "Roll your shoulders back twice and plant both feet flat on the floor.",
        "Pocket the stone on your dominant side and walk in within one minute.",
      ],
      breathing: "Courage breath: in for 4, hold for 4, out for 4 — three rounds, standing tall, chin level.",
      mindfulness: "Victory rehearsal: picture yourself walking in, greeted warmly, answering the first question well. Run it twice, in detail.",
    },
  },
  {
    id: "lapis-lazuli",
    kind: "crystal",
    name: "Lapis Lazuli",
    situations: ["hard truths to tell", "studying", "public speaking", "finding words"],
    keywords: ["truth", "speak", "speech", "words", "study", "exam", "learn", "honest", "voice", "wisdom"],
    uses: ["desk", "pouch"],
    howTo: "Wear or hold it when the words matter — speeches, exams, honest talks.",
    ritual: {
      steps: [
        "Hold the lapis at your throat for thirty seconds, feeling its cool weight.",
        "Rub it three times with your finger and say aloud: “True words, kindly spoken.”",
        "Speak your opening sentence out loud to the empty room, twice.",
        "Wear or pocket the stone; touch it once before you begin for real.",
      ],
      breathing: "Humming exhale: breathe in normally, then hum one low note all the way out. Five hums, feeling the throat buzz.",
      mindfulness: "First-sentence-only rehearsal: hold ONLY your opening line in mind — let the rest of the speech wait its turn.",
    },
  },
  {
    id: "moonstone",
    kind: "crystal",
    name: "Moonstone",
    situations: ["big changes", "travel nerves", "new chapters", "emotional tides"],
    keywords: ["change", "travel", "journey", "new", "transition", "emotional", "tide", "intuition", "beginning"],
    uses: ["pouch", "bath", "bedside"],
    howTo: "Carry it through transitions — first days, trips, new chapters.",
    ritual: {
      steps: [
        "At night, hold the moonstone to the window (or moonlight, when there is any) for one minute.",
        "Rub it three times with your finger and say aloud: “I bend like water, I hold like stone.”",
        "Name one thing that is ending and one thing that is beginning — out loud.",
        "Tuck the stone into your pouch or bag for the first day of the new chapter.",
      ],
      breathing: "Tidal breath: in for 5, out for 5, in a slow wave rhythm like water on sand. Eight waves.",
      mindfulness: "Two-column noticing: picture what ends on your left and what begins on your right; bow to the left, then turn to the right.",
    },
  },
  {
    id: "selenite",
    kind: "crystal",
    name: "Selenite",
    situations: ["cluttered mind", "stale rooms", "need to reset", "after arguments"],
    keywords: ["reset", "cleanse", "clutter", "stale", "argument", "fight", "space", "clearing", "fresh"],
    uses: ["desk"],
    howTo: "Rest it by the door of a room that needs clearing out.",
    ritual: {
      steps: [
        "Open a window a crack and rest the selenite by the door. (Keep it dry — selenite dissolves in water.)",
        "Walk the room's corners slowly, pausing in each one; brush the air downward with your hand as you go.",
        "Return to the stone, rub it three times with your finger, and say aloud: “This room is clean and quiet.”",
        "Leave the stone by the door for one hour, then put it back on its shelf.",
      ],
      breathing: "Clearing breath: three sharp exhales through the nose, then one long slow inhale. Three rounds per corner.",
      mindfulness: "Fresh-eyes noticing: pick one object in the room and study it as if seen for the first time — color, texture, weight, story.",
    },
  },
  {
    id: "hematite",
    kind: "crystal",
    name: "Hematite",
    situations: ["scattered thoughts", "overwhelm", "need to ground", "busy days"],
    keywords: ["ground", "overwhelm", "scatter", "busy", "panic", "steady", "feet", "chaos", "calm down"],
    uses: ["desk", "pouch"],
    howTo: "Roll it between your palms when the day spins too fast.",
    ritual: {
      steps: [
        "Sit down, plant both feet flat on the floor, and set the hematite between your palms.",
        "Roll it between your palms nine times, pressing firmly.",
        "Press your feet hard into the floor and say aloud: “Feet on the floor, mind in the room.”",
        "Keep the stone in your pocket for the next hour; press your feet down whenever the spin returns.",
      ],
      breathing: "4-count grounding: in for 4, hold for 4, out for 4 — pressing your feet into the floor on every exhale. Six rounds.",
      mindfulness: "Weight check: feel the exact weight of your body in the chair, your feet on the floor, the stone in your hand — heavy is good.",
    },
  },
  {
    id: "carnelian",
    kind: "crystal",
    name: "Carnelian",
    situations: ["procrastination", "creative drought", "low drive", "cold mornings"],
    keywords: ["motivat", "procrastinat", "drive", "lazy", "action", "creative", "passion", "warmth", "go"],
    uses: ["desk", "pouch"],
    howTo: "Keep it by the kettle — touch it before starting the avoided task.",
    ritual: {
      steps: [
        "Set the carnelian beside the avoided task — on the laptop, the canvas, the pile of letters.",
        "Warm it in your closed fist for thirty seconds, then rub it three times with your thumb.",
        "Say aloud: “Begin badly, begin now.”",
        "Touch the stone once more and do the first two minutes of the task immediately.",
      ],
      breathing: "Spark breath: five quick in-and-out breaths through the nose, then one deep slow inhale. Two rounds, then begin.",
      mindfulness: "Shrink the task: picture ONLY the first two minutes — opening the file, threading the needle — and let the rest stay blurry.",
    },
  },
  {
    id: "green-aventurine",
    kind: "crystal",
    name: "Green Aventurine",
    situations: ["gambling on luck", "first attempts", "garden work", "general unease"],
    keywords: ["luck", "chance", "gamble", "garden", "unease", "opportunity", "risk", "hope", "calm"],
    uses: ["pouch", "desk"],
    howTo: "Pocket it when trying something for the first time.",
    ritual: {
      steps: [
        "Hold the green aventurine in your palm and look at it closely for thirty seconds.",
        "Rub it three times with your finger and say aloud: “Luck favors the trying.”",
        "Tap your pocket three times, then place the stone inside.",
        "Take the first-timer's step — the application, the seed, the hello — within the hour.",
      ],
      breathing: "Hopeful breath: slow inhale for 6, then smile gently through the whole exhale. Five rounds.",
      mindfulness: "Best realistic outcome: picture the most likely GOOD result in full detail — who is there, what is said, how it feels.",
    },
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
    ritual: {
      steps: [
        "Crack a window, light one end of the bundle, and blow it out so it smoulders.",
        "Walk each corner of the room, fanning the smoke upward with your hand.",
        "Rub a dried leaf between your fingers, drop it in a fireproof dish, and say aloud: “Out with the stale, in with the clear.”",
        "Snuff the bundle in sand, air the room for ten minutes, and wash your hands.",
      ],
      breathing: "Smoke-follow breath: watch the smoke rise and breathe out with it — long, slow, downward exhales. Eight rounds.",
      mindfulness: "Slow room walk: circle the room once at half speed, noticing where the air feels heaviest, and end where it feels lightest.",
    },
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
    ritual: {
      steps: [
        "Crush a pinch of dried lavender between your palms and inhale deeply, three times.",
        "Tuck the sachet under your pillow (or scatter a handful into a hot bath).",
        "Press your palms — still scented — over your face for thirty seconds and say aloud: “The day is done, and I am done with it.”",
        "Lights low from here: no screens, just bed or bath.",
      ],
      breathing: "Pillow breath: face near the sachet, in through the nose for 4, out through the mouth for 8. Six rounds.",
      mindfulness: "Backward replay: run today's events in reverse, quickly and without judgment, then let the reel dissolve into dark.",
    },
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
    ritual: {
      steps: [
        "Brew one heaped teaspoon in just-boiled water; cover and steep for five full minutes.",
        "Cup your hands around the warm mug, lean in, and breathe the steam three times.",
        "Take three slow sips, then say aloud: “Soft belly, soft mind.”",
        "Finish the cup an hour before bed — no rushing, nowhere else to be.",
      ],
      breathing: "Steam breath: inhale the warm steam for 4, exhale gently for 6, five times before the first sip.",
      mindfulness: "Warmth tracking: follow the tea's warmth from lips to throat to belly, sip by sip, and notice the shoulders drop.",
    },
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
    ritual: {
      steps: [
        "Lay a fresh sprig on your desk where you will see it while you work.",
        "Strip three leaves, crush them between your fingers, and inhale sharply.",
        "Rub your scented fingertips together and say aloud: “I keep what I learn.”",
        "State your session's single goal out loud, then start the timer.",
      ],
      breathing: "Alert breath: two short sniffs in through the nose, one steady exhale for 4. Six rounds, eyes open.",
      mindfulness: "Goal-on-lips: repeat your session goal silently on every exhale for one minute — nothing else gets airtime.",
    },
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
    ritual: {
      steps: [
        "Slap three fresh mint leaves between your palms to wake the scent, then inhale deeply.",
        "Drop them in cold water (desk) or hot water (after meals) and wait two minutes.",
        "Rub one leaf on each wrist, breathe in, and say aloud: “Wake up — the day needs me.”",
        "Drink the glass slowly at your desk; stand and stretch when it is empty.",
      ],
      breathing: "Wake-up breath: in for 3, hold for 2, out for 3 — six crisp rounds, sitting tall.",
      mindfulness: "Cold-sense check: close your eyes and find every cool sensation — the glass, the air on your skin, the mint on your tongue.",
    },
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
    ritual: {
      steps: [
        "Fill a small cloth pouch with dried mugwort and rub it between your palms to wake it.",
        "Hold it to your nose, inhale three times, and say aloud: “Dreams, speak plainly tonight.”",
        "Write one dream question on paper (“What should I notice about…?”) and set it by the bed.",
        "Slip the pouch inside your pillowcase and keep a pen within reach for the morning.",
      ],
      breathing: "Moon breath: slow inhale for 6, even slower exhale for 8, in the dark. Eight rounds.",
      mindfulness: "Question holding: repeat your single dream question silently until sleep takes it — if other thoughts come, return to the question.",
    },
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
    ritual: {
      steps: [
        "Bruise a handful of fresh leaves between your fingers and breathe in the lemon scent, three times.",
        "Brew them for four minutes, then hold the cup up to the light and look through it.",
        "Say aloud: “Sun in a cup — gloom, be gone.”",
        "Drink it by a window; step outside for two minutes afterwards, whatever the weather.",
      ],
      breathing: "Bright breath: in for 4, hold for 2 while smiling gently, out for 6. Five rounds.",
      mindfulness: "Two good things: name two small good things about today out loud — tiny counts, silly counts.",
    },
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
    ritual: {
      steps: [
        "Scatter a handful of petals over a warm bath (or brew two buds gentle and pink).",
        "Hold one petal to your cheek for thirty seconds, feeling its softness.",
        "Step in (or wrap both hands around the cup) and say aloud: “I deserve tenderness, starting with my own.”",
        "Soak or sip for at least fifteen minutes — this one is not to be hurried.",
      ],
      breathing: "Petal breath: inhale the rose scent for 5, exhale slowly for 7. Seven rounds, shoulders under the water.",
      mindfulness: "Hand on heart: rest one hand over your heart, feel the bath's warmth and your own pulse, and thank your body for carrying you.",
    },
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
