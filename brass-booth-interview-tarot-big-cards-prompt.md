# Brass Booth — Interview tarot reveal shows the card big, like the tarot page (Nov 21, 2026)

## Goal
When a card is first revealed in the interview tarot step ("Pick your fate"), it shows big on screen, exactly like the reveal on the tarot card page. Deploy when done.

## Context (James, Nov 21, phone test)
- In the interview, tapping a tarot card flips it small in the spread and only shows the one-line meaning underneath. On the tarot page the same tap shows the card big. The interview's first reveal should match the tarot page.

## Code facts (verified Nov 21)
- Tarot page (`src/tarot-view.ts`, `showCardFocus`): first tap flips the card AND opens a `.card-focus` overlay — big card image + name caption, tap to dismiss, auto-removes after 2600 ms. Tapping an already-flipped card opens the overlay again (early return on `revealed.has(i)`).
- Interview tarot step (`src/interview-view.ts`, tarot branch ~lines 241-290): tap flips the card, shows the one-line meaning, disables the flip button (`flip.disabled = true`), and never opens any overlay. There is no re-tap path at all.
- The `.card-focus` overlay styling already exists and is shared; the interview needs the same overlay behavior, not a new look.

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. On first reveal in the interview tarot step, open the same `.card-focus` overlay as the tarot page (big card image + name caption, tap to dismiss, auto-remove after 2600 ms). Same look, same timing — reuse the existing overlay class/CSS, do not invent a new presentation.
3. Keep the flip button enabled after reveal so tapping an already-revealed card opens the overlay again, mirroring the tarot page's early-return pattern (`revealed.has(i)` → focus only, no re-flip). The one-line meaning still shows under the card and the Continue button still unlocks only once all three cards are revealed; re-taps must not re-fire reveal logic.
4. The overlay must append to the interview's root container so it covers the screen the same way it does on the tarot page, and must not break the dealing animation (900 ms) or the Continue → submitTarot flow.
5. Do NOT touch: prompt wording, the pre-recorded prompt clips, quip generation/batching, the drop timing / playback fix (that run goes first — same file, `interview-view.ts`, so this run starts from ITS head), the thread display, the wait-for-quiet behavior, decks, theme, calendar, Sara rounds, deck menu, readings/summary logic, Firestore rules, App Check, voice/model, quota config.
6. Tests: keep the baseline green; add tests — first reveal opens the overlay; overlay auto-removes; tap dismisses it; re-tap re-opens it without re-flipping; Continue still gated on all three revealed; meaning still shows. `tsc` clean, `npm run build` passes.
7. Headless verification (system Chrome) at 390px, 320px, desktop: drive the interview to the tarot step, tap a card, confirm the big overlay appears and lifts after ~2.6 s leaving the small revealed card in the spread; tap a revealed card again and confirm it enlarges again; confirm Continue stays hidden until all three are revealed. Zero console errors, zero overflow. Screenshots: `/tmp/booth-interview-tarot-390.png`, `/tmp/booth-interview-tarot-320.png`, `/tmp/booth-interview-tarot-desktop.png` (visually inspect them).
8. Deploy hosting to `local-sky-horoscope.web.app` when done.
9. Report: what changed (files), test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
194/194 tests green at commit `3eb535d` (drop-timing run, Nov 21, 2026). This run starts AFTER the drop-playback fix run finishes — read the actual HEAD and test count at start.
