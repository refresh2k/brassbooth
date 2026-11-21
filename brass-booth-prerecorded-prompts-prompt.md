# Brass Booth — Pre-recorded interview prompts (Nov 20, 2026)

## Goal
Stop calling live TTS for the same static interview questions on every run. Record each one once with the Brassmaster voice and play the file when the step shows up. Deploy when done.

## Context
- Every interview run currently calls live TTS for each static prompt (`tts.speak(step.prompt)` in `src/interview-view.ts` renderAsk, line ~311). The prompts never change, so every call is wasted quota.
- The static prompts (9 total, exact strings — do not reword them):
  1. "When exactly were you born?" (birth-moment)
  2. "Pick your fate" (tarot — `TAROT_STEP_HEADING`)
  3. "Where were you born?" (birth-place)
  4. "What's been on your mind most lately?"
  5. "How are your closest relationships right now?"
  6. "How is work — or whatever fills your days — feeling?"
  7. "In a word or two, how would you describe your mood this week?"
  8. "Is there a decision you're circling around?"
  9. "What would you most want the next month to bring?"
- Voice: Fenrir, model `gemini-3.8-flash-tts` on the quota project (`fbailogic26vrt-3063`, App Check via reCAPTCHA Enterprise — see `src/quota-app.ts`). Recordings must use the same voice so the interview sounds consistent.
- Baseline: 166/166 tests green, commit `412eaca` (App Check on quota app). Tree clean at start.

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. Generate one audio clip per static prompt (9 clips) with the quota TTS in the Fenrir voice. Use real reCAPTCHA attestation (headless Chrome through the app's own TTS path) or a temporary debug token on the quota project — either way, no debug token is shipped and any temporary token is deleted after generation. Verify every clip plays and sounds right (listen via waveform/duration sanity + headless playback); re-record any clip that is silent, clipped, or garbled.
3. Save the clips as static assets in the repo (e.g. `public/prompts/`), committed. Keep them small (browser-playable format; convert from WAV to a compressed format if the tooling is available, otherwise ship the WAVs — total size must stay reasonable for a web deploy). Filenames must map cleanly to the prompt (one obvious file per prompt).
4. Wire `src/interview-view.ts`: when a step renders, play the matching pre-recorded clip instead of calling live TTS for the prompt. The clip playback must go through the existing TTS control so mute, stop, and replay keep working for interview prompts exactly as they do today.
5. Fallback: if a clip fails to load or play, fall back to live TTS for that prompt — the interview never goes silent and never blocks. If a prompt has no clip (e.g. a question added later), it uses live TTS.
6. Do NOT touch: the quips (dynamic — `speakQuipWhenQuiet`, line ~386, stays live TTS), the Today reading (dynamic, stays live TTS), the prompt wording, decks, theme, calendar, Sara rounds, deck menu, readings/summary logic, Firestore rules, App Check, voice/model, quota config.
7. Tests: keep the 166 baseline green; add tests (every static prompt maps to a clip file that exists; fallback to live TTS when a clip is missing/unplayable; mute/stop still apply to clip playback). `tsc` clean, `npm run build` passes.
8. Headless verification (system Chrome) at 390px, 320px, desktop: run the full interview (tarot → place → open questions) and confirm the prompts play from files with ZERO live TTS API calls for prompts, while a quip still goes through live TTS. Zero console errors, zero overflow. Screenshots: `/tmp/booth-prompts-390.png`, `/tmp/booth-prompts-320.png`, `/tmp/booth-prompts-desktop.png` (visually inspect them).
9. Deploy hosting to `local-sky-horoscope.web.app` when done.
10. Report: what changed (files + clip list with sizes), test count, headless results (prompt TTS calls = 0, quip TTS call = 1), deploy URL + live bundle hash, whether a debug token was used (and that it was deleted), and deferred items listed explicitly.
