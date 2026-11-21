# Brass Booth — App Check on the quota app (reCAPTCHA Enterprise) (Nov 20, 2026)

## Goal
Give the quota FirebaseApp a valid App Check token so Brassmaster TTS stops 401ing. Deploy when done.

## Context (verified by Spanky, Nov 20)
- TTS to `fbailogic26vrt-3063` returns 401 "Firebase App Check token is invalid" since ~19:00 Nov 20 (was 200 at 18:38). Reproduced with a bare curl — the backend demands a valid token. All enforcement toggles are OFF (AI Logic Basic-Monitoring, enforces Jan 21, 2027; template mode unenforced; authenticated-users mode unenforced), so the toggle state does not explain it — the fix is a real provider, mirroring the live project.
- James created a score-based reCAPTCHA Enterprise key for the quota project and registered the quota web app with it. Site key (public — it ships in client code): `6Lf7syouAAAAAN4XYEPfvUXbnwNohXaPXQvxhZHG`.
- Current code: `src/quota-app.ts` explicitly initializes NO App Check on the quota app; `src/firebase.ts` (live app) shows the working pattern — `initializeAppCheck` with `ReCaptchaEnterpriseProvider` + `isTokenAutoRefreshEnabled: true`, and `getAI` with `useLimitedUseAppCheckTokens: appCheck !== null`.
- Baseline: 160/160 tests green, commit `8bd9d5c` (quip-speak). Tree clean at start.

## Steps
1. Safety snapshot first: commit the current tree before changing anything.
2. Store the site key in the repo `.env` as `VITE_QUOTA_APPCHECK_SITE_KEY` (public site key — same treatment as the live project's `VITE_APPCHECK_SITE_KEY`) and read it via `import.meta.env` in `src/quota-app.ts`. Do not hard-code it in source.
3. In `src/quota-app.ts`, initialize App Check on the quota app with `ReCaptchaEnterpriseProvider` (auto-refresh on), mirroring `src/firebase.ts`. Pass `useLimitedUseAppCheckTokens: true` to `getAI` for the quota app, same as the live app does when App Check exists. No other file's App Check behavior changes.
4. Keep the graceful-degradation contract: if App Check or TTS fails, the app shows its "Voice failed" note and text readings keep working — TTS never blocks a reading.
5. Do NOT touch: quip-speak delivery, quip generation/batching, decks, grimoire theme, calendar, Sara rounds, deck menu, reading/summary logic, Firestore rules, the live project's App Check, voice/model (Fenrir, gemini-3.8-flash-tts), quota config, the 20/day Flash text limit behavior.
6. Update `TTS-POINTBACK.md` if the App Check wiring changes the point-back steps.
7. Tests: keep the 160 baseline green; add tests (App Check initialized on the quota app with the provider; `getAI` uses limited-use tokens; failure still degrades gracefully). `tsc` clean, `npm run build` passes.
8. Headless verification (system Chrome) at 390px, 320px, desktop: TTS requests to the quota project return 200 with audio. Verify against the LIVE deployed URL (local-sky-horoscope.web.app — a domain the key covers), not localhost, since the key is domain-restricted. If headless attestation is bot-flagged, use the temporary-debug-token pattern for the check only (create on the quota project, inject, delete after, secret shredded, never shipped) and say so in the report. Zero console errors, zero overflow. Screenshots: `/tmp/booth-tts-appcheck-390.png`, `/tmp/booth-tts-appcheck-320.png`, `/tmp/booth-tts-appcheck-desktop.png` (visually inspect them).
9. Deploy hosting to `local-sky-horoscope.web.app` when done.
10. Report: what changed (files), test count, headless results (200s + audio confirmed), deploy URL + live bundle hash, whether a debug token was used (and that it was deleted), and deferred items listed explicitly. If TTS still 401s after this, say so plainly with the observed status — do not claim success.
