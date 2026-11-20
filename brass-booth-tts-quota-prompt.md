# Brass Booth — Brassmaster TTS on Sprint 2 quota project (Nov 20, 2026)

## Goal
Wire Gemini TTS so Brassmaster speaks: it reads the fortune (Today reading) and asks the interview questions, using the Sprint 2 quota Firebase project. Live URL stays https://local-sky-horoscope.web.app. Deploy when done.

## Context (verified by Spanky, Nov 20)
- Quota Firebase project: `fbailogic26vrt-3063` (Sprint 2, @gcplab.me account; James added Firebase to it in the console). Window ends Mon Nov 23, 2026 at midnight PT; the quota project is DELETED at expiry, code survives, the app must point back to `local-sky-horoscope` after.
- Live app project: `local-sky-horoscope` (hosting stays here; do NOT move hosting to the quota project).
- Quota project web config is staged at `/home/refresh/horoscope/quota-firebase-config.json` (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId). Read it from that file; never hard-code the values into source.
- Baseline: 137/137 tests green, commit `6bf272a` (deck menu unify, Nov 20). Tree clean at start.
- Builder setup: install the Firebase agent tools FIRST (`npx skills add firebase/agent-skills`) and use them for ALL Firebase connection work.

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. Wire Gemini TTS via Firebase AI Logic against the quota project (`fbailogic26vrt-3063`). Expected pattern: a second FirebaseApp instance used only for AI calls, so TTS consumes the quota project's quota, not the free tier; hosting and all other Firebase use stay on `local-sky-horoscope`. If the dual-app pattern does not work, say so in the report and use the least-invasive working alternative that keeps the live URL and live app intact — do not silently move hosting.
3. Brassmaster voice: TTS reads the Today fortune aloud and speaks the interview questions as they appear. Pick one characterful Gemini TTS voice fitting Brassmaster (showman/ringmaster); add a visible mute/stop control on the reading and interview views. No voice picker UI.
4. Failure behavior: if TTS is unavailable or errors, show a short clear message and keep the text reading fully working — TTS never blocks a reading.
5. Do NOT touch: tarot art (no image-gen re-do — decks are public-domain assets), decks, grimoire theme, calendar, Sara rounds 1–3, deck menu unify, reading/summary logic, Firestore rules, App Check, the 20/day Flash text limit behavior.
6. Point-back: record the exact steps to switch the app back to `local-sky-horoscope` for AI calls after the quota project is deleted (Nov 23), in the repo README or a short file at the repo root. Do not switch it back now.
7. Tests: keep the 137 baseline green; add tests for the TTS wiring (quota app instance used, mute/stop control, failure fallback, no regression to text readings). `tsc` clean, `npm run build` passes.
8. Headless checks (system Chrome) at 390px, 320px, desktop: TTS control present on reading + interview, a TTS request goes out against the quota project (verify via network/AI Logic call, not just UI), mute/stop works, zero console errors, zero overflow.
9. Deploy hosting to `local-sky-horoscope.web.app` when done. Screenshots: `/tmp/booth-tts-390.png`, `/tmp/booth-tts-320.png`, `/tmp/booth-tts-desktop.png` (visually inspect them).
10. Report: what changed (files), test count, headless results, deploy URL + live bundle hash, voice chosen, and the point-back steps. Deferred items listed explicitly.
