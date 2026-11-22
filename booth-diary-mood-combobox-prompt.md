# Brass Booth — Diary mood: one type-or-pick box, chips gone (Nov 22, 2026)

## Goal
The diary Mood field becomes ONE box: the user can type any mood freely, or open a dropdown of the preset moods and pick one into the box. The wall of 13 suggestion chips under the field goes away entirely. Deploy when done.

## Context (James, Nov 22, 09:34 CT, phone screenshot + words)
- James screenshot: the diary entry form shows the "How does today feel?" text box with thirteen pill chips under it (Happy, Calm, Content, Excited, Grateful, Hopeful, Tired, Stressed, Anxious, Sad, Lonely, Irritable, Bored, Angry) eating half the screen.
- James, verbatim: "I don't know what it was thinking on this mood selector thing but um maybe that just be that one box that says other and then um you know have those be like drop down selections that you could choose but you could also just type in that box too right" — one box, dropdown selections available, free typing equally allowed.

## Code facts (verified Nov 22)
- `src/diary-view.ts`: the mood field is `<input id="d-mood" type="text" maxlength="60">` plus a `<div id="d-mood-chips">` of suggestion chips (built ~line 57-89); tapping a chip copies its label into the input and focuses it. The saved mood is simply the input's trimmed value (line ~180), and the remedy tie-in reads the same value — both stay untouched.
- The preset list is the current chip labels: Happy, Calm, Content, Excited, Grateful, Hopeful, Tired, Stressed, Anxious, Sad, Lonely, Irritable, Bored, Angry.
- A dropdown-unification run lands before this one: `#oracle-select` and `#theme-select` and the deck dropdown share one rounded dropdown look via shared CSS. The mood box's closed control must wear that same shared styling.

## Steps
1. Safety snapshot first: commit the current tree before changing anything. (Earlier runs today landed commits after 735387f — whatever HEAD is when you start is the baseline; do not revert any of it.)
2. Remove the chips: delete the `#d-mood-chips` container from the diary form markup and all chip-building code in `src/diary-view.ts`, plus any now-dead chip CSS.
3. Make `#d-mood` a type-or-pick combobox: keep the same input (same id, maxlength, placeholder), backed by a `<datalist>` holding the 13 preset moods, so the user can type anything or pick a preset from the dropdown the browser offers. Style the input with the same shared dropdown styling the oracle/style selects use (same background, border, radius, padding, text treatment) so it belongs to the same family. Picking a preset fills the box with that word; the user can keep editing it afterward; a fully custom typed mood works; empty stays allowed.
4. Do NOT touch: what gets saved (the trimmed input value), the remedy tie-in that reads mood + words, entry listing/editing, or any other diary behavior.
5. Tests: keep the whole suite green from the starting HEAD — update any diary tests that assert the chips exist. `tsc` clean, `npm run build` passes.
6. Headless verification (system Chrome) at 390px: screenshot the diary form — one mood box, no chip wall; exercise the field: pick a preset from the dropdown and save an entry, then type a custom mood and save — both persist and show in the entry list. Zero console errors.
7. Deploy hosting to `local-sky-horoscope.web.app` when done.
8. Report: what changed (files), test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
Whatever HEAD the horoscope repo is at when this run starts (the dropdown fix and the wheel fix land first). Standalone run in the horoscope repo.
