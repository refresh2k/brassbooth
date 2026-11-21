# Brass Booth — Drop the Brassmaster when the quip audio starts playing, not when the speak call starts (Nov 21, 2026)

## Goal
The Brassmaster gif drops at the moment the quip's voice actually starts playing — not when the TTS request goes out. Deploy when done.

## Context (James, Nov 21, phone test)
- On his phone the gif drops when the TTS request is sent, then sits silent while the audio comes back, instead of dropping with the voice.
- Root cause, verified in code Nov 21: in `speakQuipWhenQuiet` (`src/interview-view.ts`), `float = showBrassmaster()` runs BEFORE `await tts.speak(text)`. `speakText` (`src/tts.ts`) awaits `synthesize(text)` — the network `generateContent` round-trip to Gemini TTS — then `playWav`, and only returns `"spoken"` once `play()` resolves at playback start. So the float is up for the whole fetch on a real network.
- Why headless missed it: the drop-timing run's headless verification used stubbed TTS audio through the real audio element, so fetch latency was ~0 and the drop appeared "44ms before the quip TTS request" with no visible gap. The ordering bug is real; the headless setup could not see it.

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. Move the drop to playback start: in `speakQuipWhenQuiet`, do NOT call `showBrassmaster()` before `tts.speak(text)`. Call `tts.speak(text)` first; only when it resolves with result `"spoken"` AND the gates still pass (token still valid, view still connected) call `showBrassmaster()`, then `watchDropEnd` as today. If the result is anything else (`blocked` / `failed` / `skipped` / `unavailable`), or the token/view gates fail after the await, there is no drop — same rule as today, just enforced after the speak resolves instead of before it.
3. Keep everything else in the flow: the pre-speak gates (muted / token / connected), the wait-for-question-audio loop (200 ms poll, 30 s cap), `watchDropEnd` (isSpeaking polling + reply-length cap), `dismissDrop` on non-spoken results. The drop still stays up while the speech plays and comes down at speech end.
4. Do NOT touch: prompt wording, the pre-recorded prompt clips, quip generation/batching, the thread display (replies stay hidden), the wait-for-quiet behavior, decks, theme, calendar, Sara rounds, deck menu, readings/summary logic, Firestore rules, App Check, voice/model, quota config.
5. Tests: keep the baseline green; update/extend `src/interview-drop-timing.test.ts` so the ordering is pinned — drop fires only after speak resolves `"spoken"`, never before; no drop when speak returns blocked/failed/skipped; mock the synthesis with a delay to prove no float exists while the request is in flight. `tsc` clean, `npm run build` passes.
6. Headless verification (system Chrome) at 390px, 320px, desktop: drive the interview with two open answers and confirm with a DELAYED synthesis that no float exists while the TTS request is in flight and the float appears when the audio starts; confirm no drop when muted; confirm no drop for an invalidated reply. Zero console errors, zero overflow. Screenshots: `/tmp/booth-drop-playback-390.png`, `/tmp/booth-drop-playback-320.png`, `/tmp/booth-drop-playback-desktop.png` (visually inspect them).
7. Deploy hosting to `local-sky-horoscope.web.app` when done.
8. Report: what changed (files), test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
194/194 tests green at commit `3eb535d` (drop-timing run, Nov 21, 2026).
