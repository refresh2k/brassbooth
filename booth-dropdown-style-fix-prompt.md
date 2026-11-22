# Brass Booth — Dropdowns unified + rounded, and style switch repaints the whole page (Nov 22, 2026)

## Goal
Two fixes ship together. (1) Every dropdown in the app shares one look — the Tarot deck dropdown is the reference — and the controls read rounded, not boxy. (2) Changing the Booth style repaints the ENTIRE page background, top to bottom: no region (James: "the background on the bottom") keeps the previous style. Deploy when done.

## Context (James, Nov 22, 09:26-09:28 CT, phone)
- James, verbatim: "the Boo[th] style drop down it doesn't match the other drop downs like from the tarot card page they should match definitely but the even the tarot card page it looks a little weird because the selections are boxy have it make them rounded a little bit"
- James, verbatim: "when changing the style of the booth it doesn't change the background on the bottom like so burlesque was set originally and I changed it to Brass Works and it still has the burlesque one down on the bottom." (His deck/style names blur — decks are Rider-Waite / Brassworks / Burlesque, styles are Brassworks / Witchy / Classic — but the actionable report is unambiguous: after a style switch, the bottom of the page keeps the previous style's background.)

## Code facts (verified Nov 22)
- Tarot deck picker is a CUSTOM dropdown (`src/tarot-view.ts`): a `.deck-toggle` button + `.deck-menu` listbox of `.deck-card` buttons. This is the look James wants matched.
- The oracle selector (`src/ouija-view.ts`, `<select id="oracle-select">`) and the Booth style selector (`src/settings-view.ts`, `<select id="theme-select">`) are native selects styled by generic form rules (`.form-grid select` in `src/style.css`) — visibly different from the deck dropdown, and squarish.
- Styles apply via `applyTheme()` (`src/theme.ts`): it only sets `document.documentElement.dataset.theme`. Style definitions: `src/styles/themes.css` carries `html[data-theme="witchy"]` and `html[data-theme="classic"]` overrides; Brassworks is the base look from `src/styles/grimoire-layer.css`, which sets the body canvas (`background-color: var(--bg-obsidian); background-image: var(--grad-oxblood-vignette)`) and fixed `body::before` / `body::after` overlays. `src/style.css` also sets `body { background: var(--sky-bg) }` and its own fixed overlays. Multiple background layers + per-theme token overrides are exactly where a bottom region can be left unpainted by a switch.

## Steps
1. Safety snapshot first: commit the current tree before changing anything. Baseline HEAD is 735387f (third-oracle run).
2. Unified dropdown look: give the deck toggle + deck menu, `#oracle-select`, and `#theme-select` one shared visual treatment — same background, border, text style, padding, and chevron/arrow treatment where applicable. Rounded, per James: a clearly rounded radius on the closed controls (pill-leaning, in keeping with the app's pill buttons) and rounded corners on the deck menu and its option rows — nothing boxy. Implement it as shared CSS (one rule set the three controls use), not three copies. Native select popups are OS-rendered and out of scope; the closed control is what gets styled. All three controls keep working exactly as today (same ids, same change behavior, same persistence).
3. Style-switch repaint: reproduce first — at phone size, switch between all three styles and screenshot the FULL page including the very bottom, before changing anything, and identify precisely which element/layer keeps the old background (check per-theme token coverage in themes.css against every background-bearing layer: body canvas in both stylesheets, the fixed ::before/::after overlays, #app, and any panel/footer reaching the page bottom). Fix the cause in the CSS/theme layer so `applyTheme`'s attribute change alone repaints everything — no reload, no JS workaround beyond the existing attribute set. All three styles must be fully consistent top to bottom after switching in any direction, including switching back to Brassworks.
4. Do NOT touch: theme color choices themselves (each style keeps its palette), deck/style/oracle behavior or persistence, the deck menu's open/close behavior, or any other view's layout.
5. Tests: keep the whole suite green from the starting HEAD (update any CSS-source assertions that pin the old select/menu rules). `tsc` clean, `npm run build` passes.
6. Headless verification (system Chrome) at 390px: screenshot the Tarot deck dropdown closed and open, the Oracle tab dropdown, and the Settings style dropdown — one family look, rounded everywhere. Then screenshot a page bottom under each of the three styles after switching live (no reload): the bottom background matches the active style in all three, in both switch directions. Zero console errors.
7. Deploy hosting to `local-sky-horoscope.web.app` when done.
8. Report: what changed (files), the diagnosed cause of the unpainted bottom (name the layer/element), test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
HEAD 735387f. Standalone run in the horoscope repo.
