# Brass Booth — Brassmaster drop goes full-screen on mobile, like the tarot cards (Nov 21, 2026)

## Goal
On mobile, when the Brassmaster drops during the interview, he takes up basically the full screen — the same full-screen treatment as the tarot card focus overlay — so he is actually visible instead of a small float lost over the chat. Deploy when done.

## Context (James, Nov 21, phone test)
- On mobile the drop is a small float over the chat thread; on the later questions it is barely visible at all. It should fill the screen like the tarot cards do when they enlarge.

## Code facts (verified Nov 21)
- Drop today (`src/interview-view.ts` `showBrassmaster`, `src/style.css` `.brass-float`): the float is `position: absolute` inside `.panel.brass-stage` (which has `overflow: hidden`), top 10px, centered, image max 220px wide / 320px tall, `pointer-events: none`, 0.55s drop-in, 0.35s leave fade. On a long mobile thread the panel is scrolled and the small float at the panel top is easy to miss.
- Tarot card focus (`src/style.css` `.card-focus`): `position: fixed; inset: 0; z-index: 40`, dimmed backdrop `rgba(4, 6, 14, 0.86)`, centered column, image `min(72vw, 300px)` with gold border + glow, 0.25s scale-in. That is the presentation to mirror.
- The drop lifecycle is owned by the drop-timing work: `speakQuipWhenQuiet` shows the float when the reply starts speaking, `watchDropEnd` dismisses it at speech end (or on invalidation/unmount), with the reply-length cap as backstop. The playback fix (drop fires at playback start) runs before this one.

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. At mobile widths (≤560px), restyle the drop as a full-screen overlay mirroring `.card-focus`: `position: fixed; inset: 0`, high z-index above the thread, dimmed backdrop, the gif centered and large (same sizing approach as the card focus image), keep the 0.55s drop-in and 0.35s leave fade, keep `pointer-events: none` so it never blocks typing or scrolling underneath, keep reduced-motion handling (no animation, still shown).
3. Desktop keeps the current small float exactly as-is — this is a mobile-only presentation change.
4. Do NOT change the drop lifecycle: it still appears when the reply starts speaking (playback fix), stays up while the speech plays, and dismisses at speech end / invalidation / unmount with the same cap. Do not add tap-to-dismiss (the speech end is the dismissal path) and do not touch the placeholder fallback (shows when the gif file fails to load — it must still render big on mobile too).
5. Do NOT touch: prompt wording, the pre-recorded prompt clips, quip generation/batching, the thread display, the wait-for-quiet behavior, the drop timing / playback fix (that run goes first — same file, `interview-view.ts`, so this run starts from the SCROLL run's head), the tarot big-card overlay, decks, theme, calendar, Sara rounds, deck menu, readings/summary logic, Firestore rules, App Check, voice/model, quota config.
6. Tests: keep the baseline green; add tests — at mobile widths the float carries the full-screen overlay styling/positioning (assert the computed positioning/backdrop via the stylesheet or a viewport-stubbed render); desktop float styling unchanged; dismissal still tied to speech end. `tsc` clean, `npm run build` passes.
7. Headless verification (system Chrome) at 390px, 320px, desktop: drive the interview to a quip, confirm at 390/320 the drop covers the viewport with the dimmed backdrop and a large centered gif, and lifts at speech end; confirm on desktop the drop is still the small float at the panel top. Zero console errors, zero overflow. Screenshots: `/tmp/booth-drop-fullscreen-390.png`, `/tmp/booth-drop-fullscreen-320.png`, `/tmp/booth-drop-fullscreen-desktop.png` (visually inspect them).
8. Deploy hosting to `local-sky-horoscope.web.app` when done.
9. Report: what changed (files), test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
194/194 tests green at commit `3eb535d` (drop-timing run, Nov 21, 2026). This run starts AFTER the interview-scroll-to-input run finishes — read the actual HEAD and test count at start.
