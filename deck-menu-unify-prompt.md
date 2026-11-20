# Brass Booth — deck menu unified look (builder run)

## Goal
Make the deck selector look like ONE thing: right now the trigger is a
plain white pill and the options are three separate gold boxes floating
underneath it. Restyle it as a single unified menu. All in one run.
Verify + deploy (deploy is the normal flow).

## Safety — do this first
Commit the current tree first if dirty (message e.g. "Pre-deck-menu
unify snapshot (Nov 20, 2026)"). Do not touch the deck logic, the
selection persistence, the rune of the day, the aspect lines, or the
other round-3 items. The pop-up list stays the home for the custom
back option (not built yet).

## Item — build it

### Deck menu: one unified piece (James)
- The trigger and the options must share the same material and
  background, so the whole picker reads as one continuous menu.
- The three deck options (Rider-Waite, Brassworks, Burlesque, each with
  its description line) become rows inside a single panel with dividers
  between them — NOT three separate gold boxes.
- Keep the behavior: collapsible, tap Decks to expand, tap a deck to
  select, closes on select, selection state visible, and the selected
  deck shown on the trigger.
- Keep it looking right in all three themes (Brassworks, witchy,
  classic) — the screenshot that raised this was the Classic theme.

## Verify, then deploy (deploy is the normal flow)
1. `npm run build` must pass; `npm run test` must stay green (129-test
   baseline + new tests for the menu); tsc clean.
2. Headless check at 390px and 320px (real fonts loaded) + desktop:
   open the deck menu in all three themes, confirm it reads as one
   unified panel, selection still works and persists, no horizontal
   overflow, no console errors. Save screenshots to
   /tmp/deck-menu-390.png, /tmp/deck-menu-320.png, and
   /tmp/deck-menu-desktop.png.
3. `npm run deploy` to local-sky-horoscope.web.app.
4. Commit the work locally (message e.g. "Deck menu unified look
   (Nov 20, 2026)").

## Report back
What changed, build/test results, deploy URL, screenshot paths, and
anything deferred.
