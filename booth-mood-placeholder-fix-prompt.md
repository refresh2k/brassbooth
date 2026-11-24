# Brass Booth — Diary mood placeholder fix (Run H, Nov 22, 2026)

In src/diary-view.ts, the diary Mood combobox (#d-mood) keeps showing its placeholder text after the user clicks into the field, which James flagged as weird on Nov 22. Fix: the placeholder clears when the field receives focus/click, and restores on blur only if the field is empty. Typing behavior, the datalist presets, and the saved value stay unchanged. Add or adjust a test covering the focus/blur placeholder behavior. Run the full test suite, commit, build, and deploy.
