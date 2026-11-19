# Brass Booth — Grimoire theme redesign (Muse builder run)

## Goal
Restyle the Brass Booth (https://local-sky-horoscope.web.app) to a "Victorian Steampunk Goth Witch" visual theme — antique brass planetary astrolabe crossed with a velvet-and-oxblood occult grimoire — using the token file already staged at src/styles/grimoire-theme.css. This is the Antigravity CLI prompt adapted for the Muse builder; James wants to see what the Muse builder can do with it before switching to Antigravity.

## Safety — do this first
1. The working tree is NOT clean (the Nov 19 calendar/fonts fix is uncommitted in src/style.css, plus the .firebase hosting cache). Commit the current tree first as a safety snapshot (e.g. "Pre-grimoire-theme snapshot (Nov 19, 2026)") before editing anything. If the tree is already clean at a commit that includes the calendar fix, skip the snapshot.
2. Do not touch Firebase config, firestore rules, App Check, decks, tarot art, copy, or any calculation / API / state / routing / ephemeris logic.

## The theme tokens
- src/styles/grimoire-theme.css is already in the repo. Import it at the top of the main CSS entry (src/style.css — verify how main.ts pulls in styles first; the app is Vite + TypeScript with plain CSS. Check package.json for Tailwind: if Tailwind IS installed, map its font/color utilities to the token variables so remaining utility classes inherit the theme; if it is not installed, ignore the Tailwind tip entirely).
- Use ONLY these tokens and utilities for the new visual layer: --bg-obsidian, --bg-velvet-void, --bg-tarnished-plate, --bg-inset-dial, --ink-parchment, --ink-parchment-muted, --ink-brass-bright, --ink-oxblood-glow, --metal-brass-light, --metal-brass-mid, --metal-brass-dark, --metal-copper, --accent-oxblood, --accent-verdigris, --grad-brushed-brass, --grad-etched-panel, --grad-oxblood-vignette, --border-brass-hairline, --border-brass-heavy, --shadow-plate-recess, --shadow-heavy-cast, --font-arcana-display, --font-grimoire-body, --font-ephemeris-mono, --ease-clockwork, --transition-lever, .grimoire-plate, .brass-actuator, .ephemeris-readout.

## CRITICAL RULES
1. DO NOT alter, break, or remove any existing horoscope calculation logic, API calls, state management, routing, or ephemeris data hooks. Only modify styling, layout structure, TS/HTML wrappers, and decorative SVG assets.
2. Import and strictly use the CSS custom properties and utility classes defined in src/styles/grimoire-theme.css.
3. Eliminate all generic SaaS/Tailwind UI defaults (remove rounded-xl plastic cards, standard gray/slate backgrounds, default blue focus rings, and generic sans-serif fonts).

## Do NOT regress the Nov 19 work
- Keep the brass top nav with the pulsing lit active tab and gold pill buttons (Nov 18 redesign).
- Keep the mobile 5-drum wheel picker (month/day/year/hour/minute snap-scroll drums) — restyle it as recessed mechanical dials, do NOT bring back native date inputs.
- Keep the calendar two-row header (month/year on its own centered line above PREV/NEXT pills) and the Nov 19 mobile font sizes (body 18px, inputs 17px, day numbers 17px, month label 20px at ≤560px). Desktop sizes stay as they are. Note: the token file's body rule sets font-size 1.15rem — the Nov 19 mobile sizes take precedence at mobile widths.
- Keep tarot art, decks, and all copy untouched.

## Design upgrades
- **Global framing & header:** Wrap the main application shell in an atmospheric obsidian and oxblood vignette frame. Style the main title in --font-arcana-display with a brushed-brass metallic text gradient and subtle engraved drop shadow. Add an ornate inline SVG astronomical divider (crescent moons, eight-pointed stars, and fine tick-mark rules) beneath the header.
- **Astrolabe / local sky visualization:** Enhance the local sky, zodiac wheel, or planetary alignment display with concentric rotating SVG brass rings, degree tick marks (0°–360°), cardinal compass needles, and verdigris (--accent-verdigris) celestial glyphs. Add slow, subtle ambient rotation (@keyframes) to outer decorative astrolabe rings using --ease-clockwork.
- **Input controls (date, time, location, sign selectors):** Restyle all inputs and selectors to look like recessed mechanical instrument dials (--bg-inset-dial with --shadow-plate-recess and --border-brass-hairline). Replace primary submit/cast buttons with .brass-actuator mechanical triggers.
- **Horoscope & reading cards:** Convert all reading containers into .grimoire-plate panels with inline SVG corner rivets/filigree brackets. Render section headings in --font-arcana-display (--ink-brass-bright), astronomical coordinates/timestamps in .ephemeris-readout, and horoscope prose in --font-grimoire-body (--ink-parchment) with decorative illuminated drop-caps on the opening paragraph.
- **Responsive polish:** Ensure all SVG astrolabe overlays scale cleanly on mobile viewports without horizontal overflow and maintain high text contrast (--ink-parchment on --bg-tarnished-plate) for comfortable reading.

Audit every component file in src/ to ensure complete visual consistency before finishing.

## Verify, then deploy (deploy is the normal flow)
1. `npm run build` must pass; `npm run test` must stay 69/69 green.
2. Headless check at 390px and 320px (real fonts loaded): header divider renders, wheel rings rotate without layout shift, no horizontal overflow, calendar header still two-row, mobile fonts still the Nov 19 sizes, desktop re-measured untouched. Save screenshots to /tmp/grimoire-390.png and /tmp/grimoire-320.png.
3. `npm run deploy` to local-sky-horoscope.web.app.
4. Commit the theme work locally (message e.g. "Grimoire theme redesign (Nov 19, 2026)").

## Report back
End with a short report: what changed per screen, what you deliberately left alone, build/test results, deploy URL, screenshot paths, and anything that didn't fit the tokens.
