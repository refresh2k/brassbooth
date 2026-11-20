# Brass Booth — Sara ideas round 3 (builder run)

## Goal
Build the 3 round-3 items from Nov 19, on top of round 2 (commit
2e4ff43, live). All in one run. Verify + deploy (deploy is the normal
flow).

## Safety — do this first
Commit the current tree first if dirty (message e.g. "Pre-Sara-round-3
snapshot (Nov 20, 2026)"). Do not touch Firebase config, firestore
rules, App Check, decks, tarot art, calculation / API / state / routing
/ ephemeris logic, or the round-1/round-2 items except where an item
below says to change them.

## Items — build all three

### 1. Wheel aspect lines bug (James)
On the wheel/chart page, the aspect lines are wrong: for most
houses/planets they do not show anything at all, and for the ones that
do show, it looks like multiple lines stacked on top of each other.
Find the cause (likely duplicated drawing per planet pair, or lines
drawn with wrong coordinates) and fix the aspect-line rendering so
every aspect shows exactly one correct line. Reproduce with the chart
in James's screenshot: Minot, North Dakota, 1982-06-15 12:00 (UTC-5),
House 10 Gemini.

### 2. Rune of the day on the calendar page (James)
The rune of the day (the rune drawn from the rune pouch) should be put
on the calendar page when selecting a date — pick a date, see that
day's rune. The rune for a date must be deterministic (same date, same
rune) so it is stable across visits.

### 3. Collapsible deck selector (James)
On the tarot page, the deck selection should be collapsible: click
"Decks" and it expands into a pop-up list to select from, instead of
taking up a lot of screen real estate. That is also where the custom
back option will live as another part of that list when it is added —
do NOT build the custom back feature in this run, only the location for
it (the pop-up list it will join).

## Verify, then deploy (deploy is the normal flow)
1. `npm run build` must pass; `npm run test` must stay green (110-test
   baseline + new tests for the new pieces); tsc clean.
2. Headless check at 390px and 320px (real fonts loaded) + desktop:
   aspect lines render once each on the Minot chart, rune of the day
   shows on the calendar date pick, deck selector collapses to a pop-up,
   no horizontal overflow, no console errors. Save screenshots to
   /tmp/sara-round3-390.png, /tmp/sara-round3-320.png, and
   /tmp/sara-round3-desktop.png.
3. `npm run deploy` to local-sky-horoscope.web.app.
4. Commit the work locally (message e.g. "Sara ideas round 3 (Nov 20, 2026)").

## Report back
Per-item what changed (including the root cause of the aspect-lines
bug), build/test results, deploy URL, screenshot paths, and anything
deferred.
