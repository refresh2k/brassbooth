# Brass Booth — Oracle Brassmaster: big GIF stage + voice, animated only while he speaks (Nov 22, 2026)

## Goal
On the Oracle tab's "Ask the Brassmaster" oracle, his answer gets the full treatment: the Brassmaster GIF on a big stage, the answer spoken aloud with the app's TTS and the standard voice controls, and the GIF ANIMATES ONLY WHILE THE VOICE PLAYS — a still frame before the speech starts and after it ends. Deploy when done.

## Context (James, Nov 22, 09:37 CT)
- James, verbatim: "on the Oracle page it added the ask Brass Master but when the Brass Master responds um we should make that also make the GIF big screen and do TTS and you know of course do all the different things to control it to where the GIF doesn't appear until the TTS drops or maybe we just have a still frame of the GIF until the TTS drops and then it starts moving something like that"
- Settled reading: big GIF staging on the answer, live TTS of the answer text, the app's usual voice controls, and the still-frame variant he offered — still frame shown until speech actually starts, animation while speaking, back to still when speech ends or is stopped.

## Code facts (verified Nov 22)
- The GIF is real and already in the app: `public/assets/brassmaster.gif`. The interview stages it with `showBrassmaster()` (`src/interview-view.ts`): a `.brass-float` over a `.brass-stage` panel while speech plays, dismissed when speech ends, with a "The Brassmaster" placeholder if the image fails.
- The Oracle Brassmaster panel (`src/ouija-view.ts`, `.brassmaster-panel`) currently has only a CSS medallion nameplate and the `#spelled` speech paragraph that types the answer. No GIF, no voice, no controls.
- Voice infrastructure exists and is shared: `src/tts.ts` (`speakText`, `stopSpeech`, `isSpeaking`, Fenrir voice) and `src/tts-control.ts` — the visible mute/stop/Listen control + status note already mounted on the Today and interview views. Mount the same control here; do not build a second voice system.
- Answers on this oracle are full sentences typed into `#spelled`; the ask pipeline, leak screen, and roast preference are unchanged by this run.

## Steps
1. Safety snapshot first: commit the current tree before changing anything. (Earlier runs today landed commits after 735387f — whatever HEAD is when you start is the baseline; do not revert any of it.)
2. Big stage: give the Brassmaster panel a stage area (the interview's `.brass-stage` pattern is the reference) where the Brassmaster shows LARGE — full panel width, prominent — above the speech text. Keep the nameplate name. The stage shows the still frame by default (see step 3).
3. Still vs animated: create a still-frame asset from the GIF's first frame (extract frame one of `public/assets/brassmaster.gif` and commit it as a PNG alongside it, e.g. `public/assets/brassmaster-still.png`). The stage displays the still image while idle, while the answer is being generated, and after speech ends. At the moment speech actually starts playing, swap to the animated GIF; when speech ends, is stopped, or errors out, swap back to the still. If the GIF or the still fails to load, fall back to the interview's placeholder treatment — never a broken-image icon.
4. Voice: when a Brassmaster answer lands, speak it through the shared TTS path exactly like the other views (respecting the persisted mute pref), and mount the shared `tts-control` on this panel so James gets the same mute / Stop / Listen behavior and status note as Today and the interview. Speaking the answer must not block or delay the typed text appearing. Asking a new question stops any current speech and resets the stage to the still.
5. Scope discipline: this staging applies ONLY to the Brassmaster oracle panel. The Ouija and Crystal ball oracles keep their current behavior exactly (board letters / orb), including no auto-speech changes. Do NOT touch the interview's own drop behavior.
6. Tests: keep the whole suite green from the starting HEAD, and add coverage for the new behavior where the suite's patterns allow (stage present on the Brassmaster panel only; still-vs-animated swap hooks; control mounted). `tsc` clean, `npm run build` passes.
7. Headless verification (system Chrome) at 390px on the Oracle tab with the Brassmaster oracle selected: screenshot the panel with the big stage showing the still frame; ask a question and verify the answer types in, the control is present with its status, and the stage swaps to the animated GIF while speech is active and back to the still when it ends (TTS itself may be stubbed/simulated in headless — say exactly what was simulated in the report; real-audio acceptance stays with James's phone). Zero console errors.
8. Deploy hosting to `local-sky-horoscope.web.app` when done.
9. Report: what changed (files), test count, headless results including what was stubbed, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
Whatever HEAD the horoscope repo is at when this run starts (the dropdown, wheel, and mood-combobox runs land first). Standalone run in the horoscope repo.
