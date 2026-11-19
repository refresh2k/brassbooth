# Brass Booth — calendar month-header overlap + bigger fonts (mobile)

Workspace: /home/refresh/horoscope. Git repo. Do not touch Firebase config, decks, tarot art, copy, or any view logic outside the Calendar view (shared font-size tokens only if needed). Do not change the brass design system (brass plates, chiseled black text, gold pills, dark wells).

## Safety
1. Commit the current working tree first as a safety snapshot — unless the tree is already clean at commit 7377960 ("Pre-calendar-fix snapshot (Nov 19, 2026)"), in which case the snapshot already exists and you skip this step. (A previous builder run was stopped after making that snapshot commit; the tree is clean.)

## Bug 1 — month/year header overlaps the NEXT pill (phone screenshot, Nov 19, 08:02 CT)
2. On the Calendar view at phone width (~390px), the month/year label "NOVEMBER 2026" collides with the NEXT pill button — the month text runs underneath the button.
3. Fix: the month/year label must never overlap either nav pill at any viewport from 320px to 480px wide. Put the month/year on its own centered line above the PREV/NEXT pills, or otherwise lay out the header as two rows (label row, nav row) with clear spacing. PREV and NEXT stay as gold pills.
4. Verify with a headless render at 390px width (and 320px): screenshot the calendar header and confirm no overlap between the month label and either pill, and that the full month name + year are visible.

## Improvement — bigger, easier-to-read fonts on mobile, app-wide
5. Fonts are small everywhere on mobile, not just the Calendar view. Increase font sizes app-wide at phone widths (320–480px): body copy, card copy, headings, buttons, nav tabs, form labels/inputs, and the Calendar view (intro copy, month/year label, weekday letters, day numbers inside the dark tiles). Target: body text comfortably readable on a phone without zooming; day numbers and tile text clearly larger while tiles still fit 7 across at 390px; do not let larger text overflow tiles, buttons, or cards, or push layouts off-screen. Desktop sizes stay as they are — scale up at mobile widths only.
6. Keep the moon-phase dots/icons on the day tiles unchanged in position.

## Verify
7. Run `npm run build` (must pass) and `npm run test` (must stay 69/69 green).
8. Deploy with `npm run deploy` (deploy is the normal flow) to https://local-sky-horoscope.web.app.
9. Report: what changed (files + before/after font sizes), build/test results, deploy result, and a 390px screenshot check confirming no overlap.
