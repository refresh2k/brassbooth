# Brass Booth — Wheel: aspect web back to selected-only prominence (Nov 22, 2026)

## Goal
On the natal wheel, the aspect web reads as a hairball: every planet's aspect chords show at once. Restore the behavior James remembers and wants — the connectors belong to the SELECTED planet; everything else sits at a whisper. The 12 house spokes and the selected-house highlight from this morning's run stay exactly as they are. Deploy when done.

## Context (James, Nov 22, 09:32 CT, phone screenshot + words)
- James sent a screenshot of his own chart (Classic style, "HOUSE 3 · LIBRA" selected) showing a dense gold web of lines filling the wheel's center, and said: "The house lines are still screwy though. It's not doing like it was before... where it just showed like connectors from the one that was selected... this looks wrong with all those extra lines for sure."
- His screenshot is the ground truth: with a house selected (no planet hot), the full aspect web still renders prominently.

## Code facts (verified Nov 22 from the git history)
- This morning's wheel run (commit 8b319a8) added the 12 house spokes AND raised non-selected aspect chord opacity in `src/wheel.ts` from 0.4 to 0.6 ("readable aspect web"). At 0.6 on a phone the entire web reads as solid clutter — that raise is what James is seeing. Before it, at 0.4, the non-selected web was faint enough that the selected planet's connectors (0.95, "hot") were effectively the only ones that read.
- The wheel already has the selection model James describes: chords for the selected planet render "hot" at 0.95; house selection highlights the selected house's boundary spokes.

## Steps
1. Safety snapshot first: commit the current tree before changing anything. (A dropdown/style fix run may have landed commits after 735387f — whatever HEAD is when you start is the baseline; do not revert any of it.)
2. In `src/wheel.ts`, drop the non-selected ("not hot") aspect chord opacity from 0.6 to a whisper — 0.15 or lower — so the unselected web is barely-there texture, not a hairball. Hot chords stay 0.95. When a house is selected and no planet is hot, the web sits at the whisper level and the spokes + house highlight carry the picture, matching James's screenshot complaint. Do not hide the chords entirely and do not change which aspects are computed, their colors, or their dash patterns.
3. Do NOT touch: the 12 spokes, the selected-house boundary highlight, planet glyphs/labels, the degree ring, tap targets, or any selection behavior.
4. Tests: keep the whole suite green from the starting HEAD — the wheel-spokes tests pin chord opacity values, so update those assertions to the new whisper value. `tsc` clean, `npm run build` passes.
5. Headless verification (system Chrome) at 390px with a real chart: screenshot (a) the wheel with a house selected — web at a whisper, spokes and house highlight clear, no hairball; (b) the wheel with a planet selected — that planet's connectors prominent at full strength, the rest whispered. Zero console errors.
6. Deploy hosting to `local-sky-horoscope.web.app` when done.
7. Report: what changed (files), test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
Whatever HEAD the horoscope repo is at when this run starts (the dropdown/style fix run lands first). Standalone run in the horoscope repo.
