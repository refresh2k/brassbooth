# Brass Booth — Interview scrolls to the answer box, not the question (Nov 21, 2026)

## Goal
When the interview moves to the next question, the box you type in is on screen and ready — no manual scrolling to find it. Deploy when done.

## Context (James, Nov 21, phone test)
- Advancing to the next question scrolls the page, but not to where the input is — the textarea sits below the fold and he has to scroll down by hand to reach it. The page should focus on the box you're typing in, not the question or whatever sits above it.

## Code facts (verified Nov 21)
- `renderThread` (`src/interview-view.ts`, ~line 170) scrolls the thread div to its own bottom (`thread.scrollTop = thread.scrollHeight`), but the ask area renders BELOW the thread in the page and nothing ever scrolls the page to it. Each new step re-renders the ask area while the viewport stays where the thread scroll left it, so the input lands below the fold on mobile.
- `renderAsk` (~line 184) renders a different primary control per step: `#ask-text` textarea (open questions), `#ask-place` text input (birth-place), the dial `#ask-dial` + Save (birth-moment), the spread `#ask-spread` + Continue (tarot), and the completion buttons (interview complete).

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. Scope: mobile viewports (≤560px) — James notes this may be a mobile-only issue. The fix applies at mobile widths; desktop scrolling behavior stays exactly as-is, and headless must prove no desktop change.
3. In `renderAsk`, after each step renders, bring that step's primary control into view: scroll the control into the viewport (centered, accounting for the sticky nav via scroll-margin or an equivalent offset) — `#ask-text` for open questions, `#ask-place` for birth-place, `#ask-dial` for birth-moment, `#ask-spread` / Continue for tarot. For the text inputs also focus the box so the keyboard is ready — the whole point of the step is typing the answer. Do not auto-focus anything on the completion screen; just scroll the buttons into view.
3. The keyboard is the acceptance criterion (James, Nov 21 phone test): on mobile the on-screen keyboard covers the type-in box when advancing to the next question. The scroll must leave the input fully visible ABOVE the keyboard with the keyboard open — focusing the textarea shrinks the visual viewport, so verify the input stays visible after focus, not just at render time. If a plain scrollIntoView lands wrong once the keyboard is up, scroll after focus (or re-scroll on resize) — report which approach was used.
4. Keep `renderThread`'s own scrolling as-is (history stays readable); do not change the thread behavior, the step order, the submit handlers, or the Continue gating.
5. Do NOT touch: prompt wording, the pre-recorded prompt clips, quip generation/batching, the drop timing / playback fix (that run goes first — same file, `interview-view.ts`, so this run starts from the TAROT run's head), the tarot big-card overlay, the thread display, the wait-for-quiet behavior, decks, theme, calendar, Sara rounds, deck menu, readings/summary logic, Firestore rules, App Check, voice/model, quota config.
6. Tests: keep the baseline green; add tests — advancing renders the next step with its input scrolled into view (bounding-rect / scroll position assertions against a stubbed viewport); text inputs receive focus on render; tarot step scrolls to the spread; completion screen does not steal focus. `tsc` clean, `npm run build` passes.
7. Headless verification (system Chrome) at 390px, 320px, desktop: drive the full interview (birth-moment → tarot → birth-place → 6 open questions) and after EVERY advance confirm the step's input is inside the viewport and, for text steps, focused; confirm the thread history is still reachable by scrolling up. Zero console errors, zero overflow. Screenshots: `/tmp/booth-interview-scroll-390.png`, `/tmp/booth-interview-scroll-320.png`, `/tmp/booth-interview-scroll-desktop.png` (visually inspect them).
8. Deploy hosting to `local-sky-horoscope.web.app` when done.
9. Report: what changed (files), test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
194/194 tests green at commit `3eb535d` (drop-timing run, Nov 21, 2026). This run starts AFTER the interview-tarot-big-cards run finishes — read the actual HEAD and test count at start.
