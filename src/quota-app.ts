/**
 * Brassmaster TTS connection (second FirebaseApp, live project).
 *
 * A SECOND FirebaseApp instance ("quota") used ONLY for Gemini TTS
 * calls, so speech synthesis stays isolated from the default app's
 * text-generation handle. Hosting, Firestore, and all text
 * generation stay on the default app (see `firebase.ts`) — this
 * module never touches those.
 *
 * Quota-window history: through Nov 22, 2026 this second app ran
 * on the Sprint 2 quota project (config staged in a JSON file at the
 * repo root) so TTS burned Sprint 2 quota instead of the live
 * project's free tier. That project was deleted Mon Nov 23, 2026 at
 * midnight PT, and the point-back (see `TTS-POINTBACK.md`) moved
 * this app onto the live project: config now comes from the same
 * `VITE_FIREBASE_*` env vars `firebase.ts` reads, and App Check uses
 * the live `VITE_APPCHECK_SITE_KEY` — never hard-coded here. A
 * second quota window (fb-ailogic26vrt-3326) ran Nov 27-30, 2026;
 * the point-back was repeated Nov 30, 2026 ahead of that project's
 * scheduled deletion. The staged file and the quota site key are
 * gone.
 */

import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from "firebase/app-check";
import { getAI, GoogleAIBackend, type AI } from "firebase/ai";

/** Live project id. TTS requests carry this in the URL path. */
export const TTS_PROJECT_ID = "local-sky-horoscope";

export interface QuotaHandles {
  app: FirebaseApp;
  ai: AI;
  appCheck: AppCheck | null;
}

/**
 * Live Firebase web config from the environment — the same
 * `VITE_FIREBASE_*` vars `firebase.ts` reads. Null when any field
 * TTS needs is missing.
 */
function readLiveConfig(): Record<string, string> | null {
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as
      | string
      | undefined,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as
      | string
      | undefined,
    appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
  };
  if (!config.apiKey || !config.projectId || !config.appId) return null;
  return config as Record<string, string>;
}

/** True when the live config has the fields TTS calls need. */
export function isQuotaConfigured(): boolean {
  return readLiveConfig() !== null;
}

let cached: QuotaHandles | null = null;

/**
 * Initialize the TTS app exactly once. Throws only when called
 * without configuration — callers must check `isQuotaConfigured()`
 * first and degrade gracefully (TTS never blocks a reading). A
 * missing App Check site key, or a non-DOM caller (Node, tests)
 * where reCAPTCHA cannot run, never throws either: the handle comes
 * back with `appCheck: null` and TTS degrades to its voice note
 * if the backend rejects the call.
 */
export function getQuotaAI(): QuotaHandles {
  if (cached) return cached;

  const config = readLiveConfig();
  if (!config) {
    // Setup instructions stay in comments/dev docs — see TTS-POINTBACK.md.
    throw new Error("The voice service isn't set up.");
  }

  // Named instance: the default app (local-sky-horoscope) is owned
  // by firebase.ts.
  const app = initializeApp(config, "quota");

  // App Check (reCAPTCHA Enterprise), mirroring firebase.ts: the
  // live backend rejects TTS without a valid token. The
  // `typeof window` guard keeps Node callers (tests) safe; in a
  // browser this behaves exactly like the live app's block.
  let appCheck: AppCheck | null = null;
  const siteKey = import.meta.env.VITE_APPCHECK_SITE_KEY as
    | string
    | undefined;
  if (import.meta.env.DEV && typeof window !== "undefined") {
    window.FIREBASE_APPCHECK_DEBUG_TOKEN =
      (import.meta.env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined) ||
      true;
  }
  // App Check needs a DOM (the provider injects the reCAPTCHA
  // script at init). Non-DOM callers skip it and keep a standing
  // handle with `appCheck: null`.
  if (siteKey && typeof document !== "undefined") {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } else if (!siteKey && !import.meta.env.DEV) {
    console.warn(
      "[brass-booth] VITE_APPCHECK_SITE_KEY is unset; TTS needs a reCAPTCHA Enterprise site key in production.",
    );
  }

  // Firebase AI Logic, Gemini Developer API backend. Regular (cached,
  // fail-open) App Check tokens: while enforcement is off, limited-use
  // tokens buy nothing - a failed mint (e.g. a 403 from the reCAPTCHA
  // Enterprise exchange) throws inside the request and fails calls the
  // backend would happily serve. Re-enable limited-use tokens (replay
  // protection) when enforcement goes on.
  const ai = getAI(app, {
    backend: new GoogleAIBackend(),
    useLimitedUseAppCheckTokens: false,
  });

  cached = { app, ai, appCheck };
  return cached;
}
