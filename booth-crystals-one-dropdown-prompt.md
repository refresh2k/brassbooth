# Brass Booth — Crystals & Herbs: one dropdown, one card, suggestions as cards (Nov 22, 2026)

## Goal
Rebuild the Crystals & Herbs cabinet as James directed: ONE dropdown holding all 20 remedies (crystals and herbs combined), styled like the app's other dropdowns; picking one shows that remedy's CARD underneath — no more two group accordions with a wall of name rows. When the Booth suggests, the suggestion shows as remedy cards too, several when the suggestion involves several. Deploy when done.

## Context (James, Nov 22, 10:04 CT, phone screenshot + words)
- James, verbatim: "This cabinet drop down looks weird. It doesn't look like it belongs to the same thing and then oddly it put a separate drop down for crystals and a separate one for herbs. So I think they should all be combined into one drop down and just display the card that is selected from the drop down instead of displaying that whole weird menu under there like I have an actual drop down menu where you pick one and then it shows the card underneath and then whenever you do the suggested thing it may show multiple cards for you know different crystals or different herbs or a combination or whatever that is the solution right all with images and stuff once we get those too"
- His screenshot shows the current page: a "CRYSTALS (12)" group header with all twelve crystal name rows listed under it as accordions (herbs below in their own group) — the "whole weird menu" he wants gone.

## Code facts (verified Nov 22)
- `src/crystals-view.ts` today: a Situation search box; a `#ch-pick` line that renders `The Booth suggests: ...` as TEXT from `recommendRemedy(q)` + `suggestionLine(top)`; and `#ch-groups` rendering two `.ch-group` blocks (crystal / herb), each a toggle header + name rows, one remedy expandable per group into `remedyDetail(r)` inside `.ch-detail`.
- The remedy images land in the run BEFORE this one: `public/assets/remedies/<remedyId>.png` (transparent PNGs) with an id-based mapping and a no-broken-image fallback. The card in this run uses that mapping.
- Dropdown family: the dropdown-unification run gave the deck dropdown, `#oracle-select`, and `#theme-select` one shared rounded look via shared CSS. The cabinet dropdown must use that same shared styling — that is the "doesn't belong to the same thing" fix.
- Data: `src/data/crystals-herbs.ts` — REMEDIES (20), CRYSTALS (12), HERBS (8), `recommendRemedy`, `suggestionLine`, and the search `matches()` helper the page already uses.

## Steps
1. Safety snapshot first: commit the current tree before changing anything. (Earlier runs today landed commits after 735387f — whatever HEAD is when you start is the baseline; do not revert any of it.)
2. Replace the two-group accordion cabinet with:
   - ONE dropdown (a native select wearing the shared dropdown styling) listing all 20 remedies in a single list — no crystal/herb split in the control. Include a neutral placeholder option (e.g. "Choose a crystal or herb").
   - A card area under the dropdown: when a remedy is chosen, show its card — the remedy's image (from the remedy-images mapping, with its graceful fallback), name, and the full detail content `remedyDetail(r)` already builds, presented as a card. Choosing another remedy swaps the card. Nothing else is listed under the dropdown — no name rows, no accordions.
3. Suggestions as cards: the Situation search stays, but its result is no longer a text line. When a search produces a suggestion, render remedy CARDS (same card presentation, image included) for the suggested remedies in the suggestion area — the top recommendation plus any further strong matches the existing helpers surface, capped at 3 cards. A suggestion can therefore show a crystal, an herb, or a combination. Tapping a suggested card's remedy also loads it into the main card area (or the card itself is the display — keep one consistent behavior and say which in the report). With no search, the suggestion area is empty as today.
4. Keep: the "Cabinet · N" count behavior (or its honest equivalent), the empty-search message behavior, `recommendRemedy` / `matches()` logic itself (presentation changes, recommendations don't), and every other page untouched.
5. Delete the now-dead group/accordion code and CSS (`.ch-group`, `.ch-names`, per-group expanded state) rather than leaving it dormant.
6. Tests: keep the whole suite green from the starting HEAD — crystals-view tests will need rework from groups/accordion to dropdown/card; that rework is expected, keep the behavioral coverage (search suggestion, empty state, detail content) equivalent or better. `tsc` clean, `npm run build` passes.
7. Headless verification (system Chrome) at 390px: screenshot the page — one dropdown in the shared family style, no group lists; pick a crystal → its card with image underneath; pick an herb → card swaps; run a Situation search that suggests → suggestion cards appear (more than one when the suggestion is a combination). Zero console errors.
8. Deploy hosting to `local-sky-horoscope.web.app` when done.
9. Report: what changed (files), what was deleted, test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
Whatever HEAD the horoscope repo is at when this run starts (the dropdown, wheel, mood, oracle-stage, settings-gear, and remedy-images runs land first). Standalone run in the horoscope repo.
