# TTS Point-Back: quota project → `local-sky-horoscope`

The Sprint 2 quota project **`fbailogic26vrt-3063` is DELETED Mon Nov 23,
2026 at midnight PT**. After that, Brassmaster TTS must run against the
live project `local-sky-horoscope` (its free-tier quota) or it degrades
to the "Voice unavailable" note. Hosting and everything else already
stay on `local-sky-horoscope` — only the TTS backend moves.

## What points at the quota project today

- `src/quota-app.ts` — second FirebaseApp (`"quota"`) + AI handle, read
  from `quota-firebase-config.json` (repo root, staged Nov 20).
- `src/tts.ts` — calls `getQuotaAI()` and nothing else Firebase.
- `src/tts.test.ts` — asserts the quota project id in two places.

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
   - Update the header comment (quota window is over).
2. Update `src/tts.test.ts`:
   - `"fbailogic26vrt-3063"` → `"local-sky-horoscope"` (both spots).
   - The "never hard-coded" test: replace the quota apiKey assertion
     with the live key redaction or drop the literal check.
3. Delete `quota-firebase-config.json` (dead project config).
4. Verify: `npx tsc`, `npx vitest run` (expect 151/151), `npm run build`.
5. Headless spot-check (see `brass-booth-tts-quota-prompt.md` step 8):
   TTS request URL must contain
   `projects/local-sky-horoscope`, control present, mute works.
6. Deploy: `npm run build && npx firebase deploy --only hosting`
   (project stays `local-sky-horoscope`; live URL unchanged:
   https://local-sky-horoscope.web.app).

## If you do nothing

TTS calls fail against the deleted project and every reading shows
"Voice unavailable — text reading unaffected." Text readings,
interview, calendar, and history keep working — TTS never blocks them.
