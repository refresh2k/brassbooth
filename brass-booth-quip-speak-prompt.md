# Brass Booth — Speak the Brassmaster interview reply quips (Nov 20, 2026)

## Goal
When the interview's background Brassmaster quip lands, speak it aloud in the Fenrir voice. Today the quip is generated and saved but never heard. Deploy when done.

## Context (verified by Spanky, Nov 20, from the code)
- `src/interview-view.ts`: open answers pair up; every two answers (or a lone answer at completion) fires `showBrassmaster()` + `kickBatch()`, which calls `askNano` (Nano, cloud Flash fallback) and saves the quip as a turn with role `"reply"`.
- The quip is never delivered: `renderThread` filters reply turns out (`turns.filter((t) => t.role !== "reply")`), and the only `tts.speak` calls in the app are the interview question (`interview-view.ts`, `tts.speak(step.prompt)`) and the Today reading. The interview TTS control's `getText` returns the last question only.
- The header comment says the reply is "kept for future spoken delivery" — that delivery was never built. This run builds it.
- TTS stack (do not change): `src/tts.ts` + `src/tts-control.ts`, Fenrir voice, `gemini-3.8-flash-tts` on the quota project `fbailogic26vrt-3063` (second FirebaseApp, see `src/quota-app.ts`). TTS confirmed live (200s) Nov 20.
- Baseline: 151/151 tests green, commit `41831fc` (Brassmaster TTS on quota project). Tree clean at start.

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. Speak the quip when it lands: in `kickBatch` (or the equivalent landing point), after the reply turn is saved and the existing guards pass (token still current, view still connected), call the interview view's existing TTS handle to speak the quip text. Reuse `tts.speak` — do not build a second speech path.
3. Guards, all required: do not speak if the user muted voice (`ttsMuted`); do not speak if the token was invalidated (user answered again before it landed) — the existing drop rule stands; do not speak if the interview view unmounted; never block the interview or the next question if speaking fails.
4. Overlap: the quip lands seconds after an answer while the user is typing, so it should not normally collide with the question audio. If a question is still playing when a quip lands, let the builder pick the least-bad behavior (queue behind it or wait for it to finish) and state the choice in the report — never talk over the question.
5. Do NOT change: quip generation (prompt, batching, Nano/cloud fallback), the thread display (reply turns stay hidden), the Brassmaster drop visual timing, decks, grimoire theme, calendar, Sara rounds, deck menu, reading/summary logic, Firestore rules, App Check, voice/model, quota wiring, the 20/day Flash text limit behavior.
6. Tests: keep the 151 baseline green; add tests for the new delivery (quip lands → speak called with the quip text; invalidated token → no speak; muted → no speak; unmounted view → no speak). `tsc` clean, `npm run build` passes.
7. Headless checks (system Chrome) at 390px, 320px, desktop: submit two open answers, observe a TTS request carrying the quip (quota project, 200), mute respected, zero console errors, zero overflow. Screenshots: `/tmp/booth-quip-speak-390.png`, `/tmp/booth-quip-speak-320.png`, `/tmp/booth-quip-speak-desktop.png` (visually inspect them).
8. Deploy hosting to `local-sky-horoscope.web.app` when done.
9. Report: what changed (files), test count, headless results, deploy URL + live bundle hash, the overlap choice from step 4, and deferred items listed explicitly.
