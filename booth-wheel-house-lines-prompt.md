# Brass Booth — Natal wheel house lines: real spokes, readable contrast (Nov 22, 2026)

## Goal
The chart wheel's house lines actually work: the 12 Whole Sign house boundaries draw as real spokes across the wheel's interior, every line system reads clearly at phone size, and selecting a house visibly lights its boundaries. Deploy when done.

## Context (James, Nov 22, 00:37 CT, phone screenshot)
- James, verbatim: "In the house lines still messed up too. Like some of them don't display, some of them display double, some of them show extra stuff. But for the most part they don't work at all."
- The screenshot shows Sara's chart (1981-06-15, Lafayette) in the verdigris theme with House 3 selected: the wheel's interior holds only a few faint aspect chords, the outer band carries short dividers and ticks, and a decorative degree ring with numbers sits outside the rim.

## Diagnosis (verified Nov 22 by rendering the wheel and inventorying every element)
- `renderWheel` in `src/wheel.ts` draws a complete, correct element set: for Sara's chart, 166 lines, zero NaN coordinates, zero duplicate endpoint pairs, 10 aspect chords for 10 aspects. The drawing DATA is not missing or doubled — this is a presentation failure.
- There are NO house spokes. Houses are Whole Sign (house boundary = sign boundary), and the only radial lines at those angles are the sign dividers, which span only the outer band (`R_BAND_OUT` 184 to `R_BAND_IN` 152) at `GOLD_FAINT` (rgba gold, 0.35) and 1px. Inside radius 152 the wheel has no house divisions at all.
- Non-highlighted aspect chords render at opacity 0.4, 1px — on the dark themes at phone scale most of the web is effectively invisible, so aspects look "not displayed."
- A decorative grimoire astrolabe ring (radius 212, outside the rim at 190) draws its OWN 5-degree ticks and 0°/30°/… labels plus orbit stars. Two tick systems + labels around one wheel reads as doubled lines and extra stuff. This ring is deliberate theme decoration (Nov 19 redesign) — it stays; the fix disambiguates the chart's own lines from it by making the chart lines unmistakably stronger and structured.

## Steps
1. Safety snapshot first: commit the current tree before changing anything. (Earlier queued runs may have landed just before this one — build on their state, do not revert any of it.)
2. House spokes: in `renderWheel`, draw the 12 house boundary spokes at each sign-boundary longitude (`s * 30` points, the same angles as the existing band dividers), running from the inner circle (`R_INNER`, 34) out to `R_BAND_IN` (152), so the interior is visibly divided into the 12 houses. Style: gold at ~0.55 opacity, 1.2px — clearly readable on every theme at phone size, distinct from the faint degree ticks. The existing band dividers stay and align with the spokes.
3. Selected-house feedback: when a house is selected, its two boundary spokes render highlighted (`GOLD_LIGHT`, full opacity, 1.6px), so tapping a house number / menu entry visibly lights that house's lines. The ASC and MC rim markers stay exactly as they are.
4. Aspect contrast: non-highlighted aspect chords go from opacity 0.4 / 1px to at least 0.6 opacity / 1.25px, so the full web reads on the dark themes at phone size. Highlighted chords stay 0.95 / 1.6px, and hard aspects stay dashed.
5. No other line changes: planet ticks, degree ticks in the band, rings, planet lanes and glyphs, and the decorative astrolabe ring (its ticks, labels, needles, orbit stars) are all untouched.
6. Do NOT touch: ephemeris or aspect computation, `wholeSignHouse`, the houses menu, chart details panel, themes/CSS outside the wheel's own line attributes, or any other view.
7. Tests: for a known chart — exactly 12 spokes at the sign-boundary angles spanning R_INNER to R_BAND_IN; the full line set contains no duplicate endpoint pairs; aspect chord count still equals the chart's aspect count with exactly one chord per aspect (the existing round-3 invariant); selecting a house marks exactly its two boundary spokes highlighted. Keep the whole suite green from the starting HEAD. `tsc` clean, `npm run build` passes.
8. Headless verification (system Chrome) at 390px and desktop: seed a profile (Sara's chart: 1981-06-15 02:00, Lafayette, LA) and screenshot the Chart page — the interior is divided into 12 houses by visible spokes, the aspect web is readable, then select House 3 and screenshot again: its two boundary spokes are lit. Compare against the pre-fix rendering and confirm nothing else moved. Zero console errors.
9. Deploy hosting to `local-sky-horoscope.web.app` when done.
10. Report: what changed (files), test count, headless results (with the before/after comparison), deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
HEAD at run start (after the custom-card-back, playtest-fixes, and stage-directions runs land). Standalone run in the horoscope repo, queued after them.
