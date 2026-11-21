# Brass Booth — Every spoken quip gets its drop; no voice when the page is hidden (Nov 21, 2026)

## Goal
If the Brassmaster's voice is heard, his drop is seen — every time, not sometimes. And a quip never speaks to a page nobody is looking at. Deploy when done.

## Context (James, Nov 21, phone test after a full refresh)
- First quip: dropped and talked. Second quip: talked, no drop. Third quip: started talking while he wasn't even looking at the page.

## Code facts (verified Nov 21)
- `speakQuipWhenQuiet` (`src/interview-view.ts`, ~line 408): awaits `tts.speak(text)` (resolves "spoken" once playback starts), THEN checks `shouldDropAfterSpeak({ result, token, replyToken, connected })`. If the user submitted another answer while the quip was synthesizing, `replyToken` moved on, the gate fails, and the function returns without dropping — but the speech it already started keeps playing. Voice without a drop. That is the intermittent pattern James saw: the drop depends on whether he answered again during synthesis, which is why it is sometimes there and sometimes not.
- `watchDropEnd` (~line 472): polls `isSpeaking()` every 200 ms and dismisses the float the first time it reads false. `isSpeaking()` (`src/tts.ts`, ~line 125) is `current !== null && !current.paused && !current.ended` — on a real phone the audio element can still report paused for a beat after `play()` resolves, so the first poll can flash-dismiss a float that should stay up for the whole speech. Hardening item, not the confirmed cause.
- Nothing anywhere checks whether the page is visible. `root.isConnected` passes while the tab is backgrounded (the view is still mounted, just hidden), so a quip whose synthesis finishes while James is in another app still speaks — to an empty room, with a drop nobody sees.

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. The drop follows the speech: once `tts.speak` resolves "spoken", show the drop whenever the view is connected. A stale token must NOT suppress a drop for speech that is already playing — if the voice is heard, the drop is seen. (If the token dies BEFORE playback starts and the speech can still be cancelled cleanly, cancelling is acceptable; once it is playing, the drop shows.)
3. Harden `watchDropEnd`: give the drop a grace period after it appears before the first `isSpeaking()` check can dismiss it (and/or require consecutive not-speaking reads), so a slow audio start on a real phone never flash-dismisses the float. Prove it with a delayed-playback test.
4. Visibility: do not start quip speech while the page is hidden (`document.hidden`). A quip that becomes ready while hidden is dropped silently — the reply is still saved, the voice just never starts — or held until the page is visible again; report which. The drop follows the same rule: no drop while hidden. This also covers the interview question clips if they share the same path — report whether they do.
5. Do NOT touch: prompt wording, the pre-recorded prompt clips, quip generation/batching, the wait-for-quiet behavior, the drop timing / playback fix, the fullscreen-drop run (separate — this run starts from ITS head), decks, theme, calendar, Sara rounds, deck menu, readings/summary logic, Firestore rules, App Check, voice/model, quota config.
6. Tests: keep the baseline green; add tests — speak-then-invalidate still drops; drop survives a slow audio start (mocked delayed `isSpeaking`); hidden page means no speech and no drop; the reply is still saved in every case. `tsc` clean, `npm run build` passes.
7. Headless verification (system Chrome) at 390px, 320px, desktop: rapid answers (invalidate during synthesis) → voice AND drop every time; delayed audio start → drop stays up for the full speech; backgrounded page → silence, no drop. Zero console errors, zero overflow. Screenshots: `/tmp/booth-drop-reliable-390.png`, `/tmp/booth-drop-reliable-320.png`, `/tmp/booth-drop-reliable-desktop.png` (visually inspect them).
8. Deploy hosting to `local-sky-horoscope.web.app` when done.
9. Report: what changed (files), test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
213/213 tests green at commit `c4b6575` (tarot big-cards run, Nov 21, 2026). This run starts AFTER the fullscreen-drop run finishes — read the actual HEAD and test count at start.
