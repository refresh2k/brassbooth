# Brass Booth — Sara's ideas batch (builder run)

## Goal
Implement Sara's 8 ideas from Nov 19 plus James's Brassmaster wording fix,
on top of the grimoire theme (live at local-sky-horoscope.web.app, commit
980163e). All in one run. Verify + deploy (deploy is the normal flow).

## Safety — do this first
Commit the current tree first if dirty (message e.g. "Pre-Sara-ideas
snapshot (Nov 19, 2026)"). Do not touch Firebase config, firestore rules,
App Check, decks, tarot art, calculation / API / state / routing /
ephemeris logic, or copy except where an item below says to change it.

## Do NOT regress
- Grimoire theme (tokens in src/styles/grimoire-theme.css) stays the
  default style, called "Brassworks" in the picker (item 8).
- Brass nav + pulsing lit active tab, gold pill buttons, mobile 5-drum
  wheel picker, calendar two-row header + Nov 19 mobile font sizes (body
  18px, inputs 17px, day numbers 17px, month label 20px at ≤560px).
  Desktop sizes untouched.
- Tarot art, decks, Nine of Swords quirk (8 swords vs printed NINE)
  untouched.

## Items — build all nine

### 1. Oracle tab (Sara)
The existing Ouija view becomes an "Oracle" tab. A setting (persisted in
localStorage, like the deck picker) chooses the oracle: "Ouija board" or
"Crystal ball". Default is Ouija board (current behavior, unchanged).
Crystal ball view: a crystal ball visual (CSS/SVG orb with misty glow)
that reveals the answer the same way the Ouija board does — same answer
logic, different presentation. No magic eight ball (explicitly dropped).

### 2. Crystals & Herbs tab (Sara)
New tab: a searchable reference for how to use crystals and herbs.
Search by situation (free text — e.g. "sensitive phone call") + browse by
crystal/herb. New dataset file (e.g. src/data/crystals-herbs.ts): starter
set of common crystals (amethyst, rose quartz, clear quartz, black
tourmaline, citrine, tiger's eye, lapis lazuli, moonstone, etc.) and herbs
(sage, lavender, chamomile, rosemary, mint, mugwort, etc.), each with:
name, what it's for (situations), how to use (desk, tea, pouch, bath),
and a tea note where relevant.
Tie-ins (keep them simple, one shared recommendation helper that picks
from the dataset by situation keywords):
- Readings include a crystal/herb recommendation when the reading is
  rough (bad day → recommendation).
- The daily post includes a suggestion.
- Diary entries can surface a suggestion based on the entry.
Sara reviews the dataset content later — list the dataset entries in the
final report so she can correct them.

### 3. Animated tarot draw / reshuffle (Sara)
The draw and reshuffle buttons animate the cards (fan/shuffle motion,
flip-in on draw; CSS keyframes using the --ease-clockwork token).
Respect prefers-reduced-motion (no animation when the user prefers
reduced motion).

### 4. Tarot first after the date picker (Sara)
Tarot becomes the first page after the date picker in the interview flow
(reorder the interview steps so the tarot draw comes right after
birth-date entry). That page carries a heading in Sara's words — pick
"Pick your fate" (report which one you used).

### 5. Chart houses menu (Sara)
Remove the full houses list below the chart. Tapping the chart wheel
opens a menu above the chart listing the houses; selecting one updates
the chart to that house and shows its details directly below the chart.
No more scrolling through the whole list.

### 6. Tarot card tap + one-line meanings (Sara)
Tapping an already-flipped card enlarges it for a few seconds, then back
(at least on mobile; do it on all sizes unless it conflicts). Under each
card, replace the name caption with a one-line meaning — new dataset, one
simple line per card (78 cards, no full reading). The name stays on the
card art itself; the caption no longer repeats it.

### 7. Rune pouch page (Sara)
New page/tab. A leather pouch image (drawn with CSS/SVG in grimoire
styling — no new asset generation needed). Click the pouch → shuffle
animation → draws a rune (Elder Futhark set — new dataset, 24 runes with
meanings) and a crystal (from the crystals dataset). The draw feeds into
the readings: store the day's draw and have the daily reading reference
the drawn rune/crystal.

### 8. Settings style picker (Sara)
Settings page gets a style picker: three whole-page styles, same layout,
different colors (like the three card decks). (1) Brassworks — the
current grimoire theme, default. (2) Witchy — darker, moonlit,
violet/silver accents. (3) Classic — traditional tarot, cream/parchment,
deep reds, classic gold. Implement as theme classes/variables on the
root, persisted in localStorage like the deck picker. All three keep the
mobile font sizes and layout intact.

### 9. Brassmaster wording (James)
Remove mechanical onomatopoeia from the reading/summary prompts
("CLANK-WHIRRRR-DING!", "clanks, hisses, and spins a dented brass
wheel", and any others like them). Plain English. Keep the roast voice,
lose the sound effects. Only the prompts change in this run — existing
saved readings keep their old text, future readings come out clean.

## Verify, then deploy (deploy is the normal flow)
1. `npm run build` must pass; `npm run test` must stay green (69/69
   baseline + new tests for the new pieces); tsc clean.
2. Headless check at 390px and 320px (real fonts loaded) + desktop: each
   new piece renders, oracle setting persists across reload, tarot order
   changed, chart menu works, card tap enlarges, style picker switches
   all three themes, no horizontal overflow, no console errors. Save
   screenshots to /tmp/sara-ideas-390.png, /tmp/sara-ideas-320.png, and
   /tmp/sara-ideas-desktop.png.
3. `npm run deploy` to local-sky-horoscope.web.app.
4. Commit the work locally (message e.g. "Sara's ideas batch (Nov 19, 2026)").

## Report back
Per-item what changed, the dataset entries added (crystals/herbs, runes,
tarot one-liners) so Sara can correct them, build/test results, deploy
URL, screenshot paths, and anything deferred.
