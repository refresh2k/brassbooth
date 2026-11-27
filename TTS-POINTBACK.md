# TTS Point-Back: quota project → `local-sky-horoscope`

## Current window: `fb-ailogic26vrt-3326` (active)

Brassmaster TTS + card-back image run against the quota project
**`fb-ailogic26vrt-3326`** through the second FirebaseApp in
`src/quota-app.ts` (config: `quota-firebase-config.json`, App Check:
`VITE_QUOTA_APPCHECK_SITE_KEY`). Text generation, Firestore, and
hosting stay on `local-sky-horoscope`. When this window ends, the
switch-back steps below apply again with the new ids substituted
(`fb-ailogic26vrt-3326` → `local-sky-horoscope`, and the quota App
Check block removed).

## History: Sprint 2 window (over)

The Sprint 2 quota project **`fbailogic26vrt-3063` was DELETED Mon Nov 23,
2026 at midnight PT**. After that, Brassmaster TTS ran against the
live project `local-sky-horoscope` (its free-tier quota) until the new
window above opened. Hosting and everything else already
stay on `local-sky-horoscope` — only the TTS/image backend moves.

## What points at the quota project today

- `src/quota-app.ts` — second FirebaseApp (`"quota"`) + AI handle, read
  from `quota-firebase-config.json` (repo root, staged Nov 20), plus
  App Check on the quota app via `VITE_QUOTA_APPCHECK_SITE_KEY`.
- `.env` — `VITE_QUOTA_APPCHECK_SITE_KEY` (quota reCAPTCHA Enterprise
  site key; also documented in `.env.example`).
- `src/tts.ts` — calls `getQuotaAI()` and nothing else Firebase.
- `src/tts.test.ts` — asserts the quota project id in two places.
- `src/quota-app.test.ts` — asserts the quota App Check wiring.

## Switch-back steps (after the quota project is deleted)

1. Edit `src/quota-app.ts`:
   - Change the `quotaConfig` import to reuse the live config — the
     smallest correct edit is to delete the JSON import and build the
     options object from the same `VITE_FIREBASE_*` env vars
     `src/firebase.ts` reads, OR simply `import { getFirebase } from
     "./firebase"` and return `{ app: getFirebase().app, ai:
     getFirebase().ai }` from `getQuotaAI()`.
   - Update `QUOTA_PROJECT_ID` to `"local-sky-horoscope"` (or rename it
     to `TTS_PROJECT_ID` — update the test import too).
   - Delete the quota App Check block (the live app in
     `src/firebase.ts` already initializes its own) and return
     `appCheck` from the live handle instead.
   - Update the header comment (quota window is over).
2. Update `src/tts.test.ts`:
   - `"fb-ailogic26vrt-3326"` → `"local-sky-horoscope"` (both spots).
   - The "never hard-coded" test: replace the quota apiKey assertion
     with the live key redaction or drop the literal check.
3. Update `src/quota-app.test.ts`: repoint the App Check assertions at
   the live key/project, or delete the file if `getQuotaAI()` becomes
   a plain alias of the live handle.
4. Delete from `.env`: `VITE_QUOTA_APPCHECK_SITE_KEY` (and its
   `.env.example` block). Delete `quota-firebase-config.json` (dead
   project config).
5. Verify: `npx tsc`, `npx vitest run` (full suite green minus any
   tests removed in steps 2–3), `npm run build`.
6. Headless spot-check (see `brass-booth-tts-quota-prompt.md` step 8):
   TTS request URL must contain
   `projects/local-sky-horoscope`, control present, mute works.
7. Deploy: `npm run build && npx firebase deploy --only hosting`
   (project stays `local-sky-horoscope`; live URL unchanged:
   https://local-sky-horoscope.web.app).

## If you do nothing

TTS calls fail against the deleted project and every reading shows
"Voice unavailable — text reading unaffected." Text readings,
interview, calendar, and history keep working — TTS never blocks them.
