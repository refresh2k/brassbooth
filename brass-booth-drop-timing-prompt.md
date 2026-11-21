# Brass Booth — Time the Brassmaster drop to the spoken reply (Nov 20, 2026)

## Goal
The Brassmaster gif drops when the reply is actually being spoken — not every two questions, and never with nothing to say. Deploy when done.

## Context (James, Nov 20)
- Right now the drop fires when a pair of answers is submitted, but the reply takes seconds to generate, so the gif drops, animates, and is gone before the reply exists — it looks like the Brassmaster dropped in and said nothing. Depending on how fast or slow the user answers, there may be only one reply in the whole interview, or several; the drops must track actual replies, not the question count.
- Current code (verified): `submitOpen` pairs open answers; on pair completion (or a lone answer at completion) it calls `showBrassmaster()` (the `/assets/brassmaster.gif` float, removed after 4.5s) + `kickBatch(token, batch, localOnly)`. `kickBatch` generates the reply (Nano/cloud Flash), saves it as a hidden "reply" turn, then `speakQuipWhenQuiet(reply.text, token)` speaks it when the question audio finishes (200 ms poll, 30 s cap, token re-checked throughout).
- Baseline: this run starts AFTER the pre-recorded-prompts builder run finishes — read the actual HEAD and test count at start (it was 166/166 at commit `412eaca` before that run). Tree state at start is whatever the prompts run leaves.

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. Remove `showBrassmaster()` from the submit/pair path — submitting answers must not drop the gif.
3. Fire the drop at the moment the reply starts being spoken: in the speak path (`speakQuipWhenQuiet` or equivalent), right before `tts.speak(text)`, after the wait-for-question-audio ends and the gates pass (token still valid, view still connected, not muted). One drop per reply actually spoken — never per pair submitted, never for a reply that will not be spoken.
4. Gating: if the reply was invalidated (token changed because the user answered again), the view is gone, or voice is muted, there is no drop and no speak. The reply turn is still saved silently (existing drop rule). The rule is: no drop without something being said.
5. Duration: keep the drop visible for the duration of the spoken reply (remove it when the speech ends) instead of the fixed 4.5 s — the Brassmaster stays on screen while he is talking. If the speech-end signal is not cleanly available, keep the float up for a duration derived from the reply length with a sane cap, and say which approach was used in the report.
6. Do NOT touch: prompt wording, the pre-recorded prompt clips (the prompts run's work — start from its HEAD), quip generation/batching, the thread display (replies stay hidden), the wait-for-quiet behavior (200 ms poll, 30 s cap, then dropped), decks, theme, calendar, Sara rounds, deck menu, readings/summary logic, Firestore rules, App Check, voice/model, quota config.
7. Tests: keep the baseline green; add tests (drop fires exactly when a reply starts speaking, not on submit; no drop when the reply is invalidated or muted; drop duration follows the speech). `tsc` clean, `npm run build` passes.
8. Headless verification (system Chrome) at 390px, 320px, desktop: drive the interview with two open answers and confirm the drop appears together with the voice (not at submit time); confirm no drop when muted; confirm no drop for an invalidated reply. Zero console errors, zero overflow. Screenshots: `/tmp/booth-drop-timing-390.png`, `/tmp/booth-drop-timing-320.png`, `/tmp/booth-drop-timing-desktop.png` (visually inspect them).
9. Deploy hosting to `local-sky-horoscope.web.app` when done.
10. Report: what changed (files), test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.
