# Brass Booth — Desktop: Settings becomes a gear icon, top right (Nov 22, 2026)

## Goal
On desktop widths, Settings leaves the tab row and becomes a small gear icon at the top-right of the brass bar. On mobile nothing changes: Settings stays in the hamburger menu where it is today. Deploy when done.

## Context (James, Nov 22, 09:54 CT)
- James, verbatim: "On the brass booth desktop site the settings tab should be a little gear icon in the top right hand corner instead of being a actual tab like all the rest but just on desktop on mobile it's fine being in the little hamburger menu"

## Code facts (verified Nov 22)
- The nav is built by `renderAppNav()` in `src/main.ts`: a `.topnav` bar with the wordmark, a `#nav-toggle` hamburger button, and a `.nav-links` div holding ten text links, Settings last (`<a href="#/settings" data-route="settings">Settings</a>`).
- The breakpoint is 720px (`src/style.css`): at ≤720px the hamburger shows and `.nav-links` becomes its dropdown; above 720px the links show as the tab row and the hamburger hides. The router marks the current route's link (aria-current) — the gear must join that behavior.
- The Settings view and the `#/settings` route are not changing. This is nav presentation only.

## Steps
1. Safety snapshot first: commit the current tree before changing anything. (Earlier runs today landed commits after 735387f — whatever HEAD is when you start is the baseline; do not revert any of it.)
2. Add a gear control to the `.topnav`, anchored to the bar's right end: an anchor to `#/settings` with a gear glyph (⚙), `aria-label="Settings"`, styled to belong on the brass bar (brass/gold treatment consistent with the bar's other elements, comfortable click target, visible focus state). It carries `data-route="settings"` so the existing current-route marking lights it up on the Settings page like the text link does today.
3. Breakpoint behavior, exactly: ABOVE 720px the gear shows and the Settings TEXT link inside `.nav-links` is hidden. AT ≤720px the gear is hidden and the Settings text link shows in the hamburger dropdown exactly as today. No width shows both, no width shows neither.
4. Do NOT touch: the mobile hamburger behavior or menu contents (beyond the Settings link staying in it), any other tab, the router, or the Settings view itself.
5. Tests: keep the whole suite green from the starting HEAD; update any nav-markup assertions and add coverage for the gear's presence + the breakpoint rules where the suite's CSS/markup test patterns allow. `tsc` clean, `npm run build` passes.
6. Headless verification (system Chrome): at 1280px — screenshot the bar: no Settings tab in the row, gear at the top right; click the gear, land on Settings, gear shows the current-route state. At 390px — no gear; open the hamburger, Settings is in the menu and works. Zero console errors at both widths.
7. Deploy hosting to `local-sky-horoscope.web.app` when done.
8. Report: what changed (files), test count, headless results at both widths, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
Whatever HEAD the horoscope repo is at when this run starts (the dropdown, wheel, mood-combobox, and oracle-stage runs land first). Standalone run in the horoscope repo.
