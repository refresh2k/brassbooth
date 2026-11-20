# Brass Booth — Sara ideas round 2 (builder run)

## Goal
Build Sara's 5 round-2 items from Nov 19, on top of the round-1 batch
(commit 4e2d1cb, live). All in one run. Verify + deploy (deploy is the
normal flow).

## Safety — do this first
Commit the current tree first if dirty (message e.g. "Pre-Sara-round-2
snapshot (Nov 19, 2026)"). Do not touch Firebase config, firestore
rules, App Check, decks, tarot art, calculation / API / state / routing
/ ephemeris logic, or the round-1 items except where an item below says
to change them.

## Do NOT regress
- Grimoire theme (Brassworks) stays the default. Mobile font sizes and
  the 5-drum wheel picker, calendar two-row header, and all round-1
  pieces (Oracle tab, crystals & herbs tab, rune pouch page, animated
  tarot draw, tarot-first interview order, chart houses menu, card tap
  enlarge + one-liners, style picker) stay working.

## Items — build all five

### 1. Crystal & herb rituals (Sara)
The crystals & herbs entries need MORE detail about what to DO with each
one — not just wear it or hold it. Add a Ritual section to every entry:
step-by-step ritual instructions (e.g. hold it, rub it three times with
your finger, say the words), plus a breathing technique and a mindfulness
practice as part of the ritual. Keep the existing one-line usage tip and
the tea notes; the ritual is an addition, not a replacement. Sara
reviews the ritual content later — list the dataset entries in the final
report so she can correct them.

### 2. Witchy theme goes green (Sara)
The witchy style in the settings picker should be GREEN backgrounds and
green boxes with GOLD font. Replace the violet/silver the previous run
picked. Brassworks and Classic stay exactly as they are.

### 3. "Not for tea" off the crystals (Sara/James)
Remove the "Not for tea" note from ALL the crystal entries on the
crystals & herbs page. It is understood that crystals do not go in tea
(only herbs do). Herbs keep their tea notes — only the crystals lose the
note.

### 4. Tab order: Tarot first, Today last (Sara/James)
Tarot moves up to the top of the tab list (before Today), and Today
moves to the end, right before Settings. All other tabs keep their
current relative order.

### 5. Real photos for the pouch and the crystal ball (James)
Use the real photos, already staged on the box:
- Rune pouch page: /rune-pouch.jpg (public/rune-pouch.jpg) — the brown
  leather drawstring pouch photo — replaces the CSS/SVG-drawn pouch.
- Oracle crystal ball view: /crystal-ball.jpg
  (public/crystal-ball.jpg) — the crystal ball on the brass stand photo
  — replaces the CSS/SVG orb.
- The reveal/mist animation stays ALIGNED ON TOP of the crystal ball
  photo — overlay it, do not lose the animation when swapping in the
  photo. Both photos are 2048x1529; size/crop them responsively for
  mobile.

## Verify, then deploy (deploy is the normal flow)
1. `npm run build` must pass; `npm run test` must stay green (110-test
   baseline + new tests for the new pieces); tsc clean.
2. Headless check at 390px and 320px (real fonts loaded) + desktop:
   ritual sections render on crystal/herb entries, witchy theme is green
   with gold font, no "Not for tea" on any crystal, tab order is Tarot
   first / Today before Settings, pouch and ball photos render with the
   ball animation aligned on top, no horizontal overflow, no console
   errors. Save screenshots to /tmp/sara-round2-390.png,
   /tmp/sara-round2-320.png, and /tmp/sara-round2-desktop.png.
3. `npm run deploy` to local-sky-horoscope.web.app.
4. Commit the work locally (message e.g. "Sara ideas round 2 (Nov 19, 2026)").

## Report back
Per-item what changed, the ritual entries added so Sara can correct
them, build/test results, deploy URL, screenshot paths, and anything
deferred.
