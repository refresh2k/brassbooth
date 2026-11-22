# Brass Booth — Generate a custom card back from Settings (Nov 21, 2026)

## Goal
The Settings tab gains a "Card back" option: the user types a short prompt describing the card back they want, the app generates it through the quota AI Logic image path, and once saved, that custom back replaces the deck backs everywhere a card back appears (tarot tab and interview). Deploy when done.

## Context (James, Nov 21, 23:54 CT)
- James, verbatim intent: if a user doesn't like the backs the decks have, they should have an option to generate a custom one — "they enter a little prompt and what they want on the card and it generates it through the credit thing."
- Placement is James's call: the option lives on the **Settings tab**.
- This is NOT about the bundled `card-back.jpg` file (the zip back) — leave that file alone. This is a user-facing generation feature.

## Code facts (verified Nov 21)
- Card backs render through `backArt(deck)` in `src/decks.ts` (each deck's own `Back.jpg`); call sites: `src/tarot-view.ts` (~line 190) and `src/interview-view.ts` (~line 437). Deck choice persists in localStorage key `brass-booth-deck`.
- The Booth has NO image generation wired today: `src/cloud.ts` is text-only (`cloudGenerate`, `cloudGeneratePro`). The quota project config sits in the repo root (`quota-firebase-config.json`; `.env` carries `VITE_QUOTA_APPCHECK_SITE_KEY`).
- Working reference for AI Logic image generation through a quota project: Plaque & Torch's card art in `/home/refresh/plaque-torch/src/card-art.ts` and `src/quota-app.ts` — same Firebase AI Logic + App Check pattern, already proven live.
- Sprint 2 quota window closes Mon Nov 23 midnight PT; the repo's quota point-back pattern (TTS-POINTBACK.md) governs what happens after. Follow the repo's existing quota/live config conventions.

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. Settings tab: add a "Card back" section showing the current back (the active deck's back, or the custom back's thumbnail when one is active). It contains: a text field ("Describe your card back…"), a Generate button, and — after a generation — a preview with **Use this back**, **Regenerate**, and **Discard**. When a custom back is saved and active, the section offers **Use deck back instead** and **Delete custom back**.
3. Generation: wire image generation through the quota AI Logic path, mirroring the Plaque & Torch card-art approach in this repo's quota config (same App Check handling). The request sends the user's description wrapped in a fixed framing for a portrait tarot card back at the same aspect ratio as the deck backs: an ornate, symmetrical card-back design with a border pattern and no letters or words. One generation per tap; show a busy state while it runs.
4. Persistence: save the generated image on-device in a durable store (IndexedDB or equivalent — localStorage is too small for images), plus which back is active (custom vs deck). It survives reloads and app restarts, and works offline once saved.
5. Rendering: when the custom back is active, BOTH back-rendering surfaces use it — the tarot tab spread and the interview card pick, including the interview's drop moment. When it is not active, per-deck backs render exactly as today. One shared resolution path (extend the `backArt` resolution or its callers) so the two places can never disagree.
6. Failure behavior: if generation is unavailable (offline, quota expired, App Check or API failure), show a plain error inside the Settings section and change nothing. The tarot flow must never break because of this feature, and a saved custom back must keep rendering with no network at all.
7. Do NOT touch: deck fronts or deck art, the deck picker, tarot meanings or reversals, readings, TTS or quips, the interview step order, the bundled `card-back.jpg`, or the quota point-back docs.
8. Tests: the Settings section renders with the current back; the generation request is built from the user prompt plus the fixed framing; saving a generated back persists across a simulated reload; both views render the custom back when active and deck backs when not; reverting and deleting work; a generation failure shows the error and leaves the active back unchanged. Keep the baseline green (292 tests). `tsc` clean, `npm run build` passes.
9. Headless verification (system Chrome) at 390px, 320px, desktop: open Settings and screenshot the Card back section. Attempt ONE real generation with a sample prompt (e.g. "clockwork owls and brass moons") through the quota path; if it succeeds, screenshot the preview and a tarot spread using the custom back. If real generation cannot complete headless, say so explicitly in the report as deferred to a phone check — do not mock or stub a fake generated image for the proof. Zero console errors, zero overflow. Screenshots: `/tmp/booth-custom-back-390.png`, `/tmp/booth-custom-back-320.png`, `/tmp/booth-custom-back-desktop.png` (visually inspect them).
10. Deploy hosting to `local-sky-horoscope.web.app` when done.
11. Report: what changed (files), test count, whether the headless generation was real or deferred and why, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
292/292 tests green at commit `2e9d91e` (tarot reversals run, Nov 21, 2026). This run is in the horoscope repo; a Plaque & Torch builder may be running in parallel in its own repo — that is fine, do not touch it.
