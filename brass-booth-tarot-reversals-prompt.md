# Brass Booth — Tarot Reversals (Nov 21, 2026)

## Goal
Tarot cards drawn in the Booth can come out reversed, in BOTH places tarot is drawn. James has never seen a reversed card in the app; reversals must occur regularly. A reversed card is read as the shadow side of its meaning, not as the upright card.

## The two draw sites (both in scope, no exceptions)
1. Interview tarot step ("Pick your fate"): `src/interview-view.ts:416`, `drawRandom(3)`.
2. Tarot tab: `src/tarot-view.ts:261` (daily seeded draw, `drawCards(deviceId:today, 3)`) and `src/tarot-view.ts:269,276` (shuffle / redraw, `drawRandom(3)`).

## Changes
1. `src/deck.ts`: each drawn card independently gets a 50% chance of being reversed at draw time, inside `drawCards`, so every call site (seeded and unseeded) inherits it. Add `reversed: boolean` to the `Card` type. The seeded draw stays deterministic: the same seed produces the same cards AND the same reversal states.
2. `src/data/tarot-meanings.ts`: add `TAROT_MEANINGS_REVERSED`, one shadow-side one-liner per card id, covering all 78 keys already in `TAROT_MEANINGS` (major-0..21, wands/cups/swords/pentacles 1..14). Meanings are shared across the three decks; art differs, meanings do not. Write the reversed lines in the same short, plain-English voice as the existing lines.
3. `src/tarot-view.ts` and `src/interview-view.ts`: a reversed card renders rotated 180 degrees (CSS transform on the card art) with a visible "Reversed" tag. Upright cards render exactly as they do today. The rotation and tag apply in the spread, the big-card view, and the tap-to-enlarge view.
4. Tapping a reversed card shows its reversed one-liner from `TAROT_MEANINGS_REVERSED`. Tapping an upright card shows the existing upright line. Never show the upright line for a reversed card.
5. The reversed state is passed into the reading context (`src/readings.ts` and the interview prompt path) so the Brassmaster's generated reading treats a reversed card as reversed. A reversed card must never be described as upright in generated text.
6. The daily seeded draw (`tarot-view.ts:261`) returns the same reversal states on repeat calls with the same device id and date. The shuffle/redraw path re-rolls reversals with each new draw.

## Tests (new or updated, all green)
1. Seeded determinism: the same seed yields identical cards and identical reversal states across calls.
2. Reversal rate: over 1000 unseeded draws, the reversed share lands between 30% and 70%.
3. Every one of the 78 card ids has a non-empty reversed one-liner, and no reversed line equals its upright line.
4. A reversed card renders with the 180-degree rotation and the "Reversed" tag; an upright card has neither.
5. Tapping a reversed card displays the reversed one-liner; tapping an upright card displays the upright one.
6. The reading context carries the reversed flag for reversed cards and omits it for upright cards.
7. Full suite green, `tsc` clean, `npm run build` passes.

## Do not touch
- The Nine of Swords 8-vs-NINE wall/printed mismatch: kept as a quirk, do not "fix" it.
- Grimoire theme tokens in `src/styles/grimoire-theme.css` and the visual-layer rules.
- Interview step order (birth-moment, tarot, birth-place, 6 open questions).
- The drop/voice work committed Nov 21 (`src/tts.ts`, `src/interview-view.ts` drop logic, `src/interview-drop-reliable.test.ts`).
- Quota / App Check config and any `.env` values.
- Deck art files.

## Verify and report
1. Run the full test suite and `tsc`; report the counts.
2. Build and deploy to https://local-sky-horoscope.web.app; report the live bundle hash.
3. Headless check at 390px, 320px, and desktop: force or seed a reversed draw and confirm the card visibly renders upside down with the "Reversed" tag, zero console errors, zero overflow. Screenshots to /tmp, paths in the report.
4. Report which of the two draw sites was checked and what the check showed for each.
