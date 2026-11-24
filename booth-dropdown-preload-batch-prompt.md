# Run I — Booth dropdown, label, and image-preload batch

Repo: /home/refresh/horoscope (The Brass Booth). Live: https://local-sky-horoscope.web.app
Four independent items from James's Nov 22 evening playtest. Do all four, then test, commit, deploy, and report.

## Item 1 — Tarot page dropdown goes phone default
On the Tarot page, the dropdown (deck/spread selector in the tarot view) still renders with the app's custom dropdown treatment, while every other dropdown in the app is now a native phone-default select. Change the Tarot page dropdown to the same native phone-default select used by the app's other dropdowns (match how the diary and Crystals & Herbs selects are built). Same options, same values, same change behavior. Remove whatever custom wrapper or classes make this one control render non-native.

## Item 2 — Crystals & Herbs: prompt text above the selector, blank first option
In the Crystals & Herbs view, the combined dropdown (#ch-select, added in Run G) has a first option whose text is the pick-a-crystal-or-herb prompt (check the exact current wording in the code). That text is too wide for the select box on mobile. Change:
1. Put that prompt text as a visible label element directly above #ch-select.
2. Make the first option of #ch-select blank (empty text, empty value).
3. With the blank option selected, no remedy card shows underneath (same as the current initial state). Picking a remedy, the card underneath, and the Situation suggestions all work exactly as now.

## Item 3 — Preload remedy and card images
When the app loads, background-preload all 20 remedy images (the PNGs under public/assets/remedies/ used by the Crystals & Herbs detail and the Rune draw result) so they render instantly when shown. Also preload the tarot card images for the currently selected deck, and preload the newly selected deck's card images when the deck changes. Requirements:
- Warm the browser cache only (for example `new Image()` per URL). Do NOT add a service worker or a precache manifest.
- Preloading starts after the app's initial render and must not block first paint or interactivity.
- No visible UI change.

## Item 4 — Oracle dropdown: "Brassmaster" option label
In the Oracle view's dropdown, the option currently labeled "Ask the Brassmaster" (check the exact current wording in the code) is renamed to "Brassmaster". Only the visible option label changes; the value and behavior stay the same. Scope is the dropdown option only, not page headings or the stage title.

## Finish
- Update or add tests for the changed behavior (blank first option + label on #ch-select, the renamed Oracle option, the Tarot select's native structure if existing tests cover it). Run the full test suite and report the count.
- Commit with a clear message. Deploy with the project-local Firebase CLI (node_modules/.bin/firebase) from the project dir.
- Verify the live bundle hash matches the local dist build, and report: test count, commit hash, live bundle filename.
- Do NOT create or reschedule any cron jobs or follow-up work.
