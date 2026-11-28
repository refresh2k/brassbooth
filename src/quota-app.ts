/**
 * Quota project connection for Brassmaster TTS + card-back image.
 *
 * A SECOND FirebaseApp instance ("quota") used ONLY for Gemini TTS
 * and card-back image calls, so speech synthesis and image
 * generation consume the quota project's quota instead of the live
 * project's free tier. Hosting, Firestore, and all text generation
 * stay on `local-sky-horoscope` (see `firebase.ts`) — this module
 * never touches those.
 *
 * Config is read from `quota-firebase-config.json` at the repo root
 * (bundled at build time); the values are never hard-coded here. The
 * reCAPTCHA Enterprise site key comes from
 * `VITE_QUOTA_APPCHECK_SITE_KEY`, mirroring how `firebase.ts` reads
 * `VITE_APPCHECK_SITE_KEY` — also never hard-coded.
 *
 * Quota-window history: Sprint 2 (Nov 20–22, 2026) ran on
 * `fbailogic26vrt-3063` (deleted Nov 23, 2026), then the point-back
 * (see `TTS-POINTBACK.md`) moved this app onto the live project.
 * The current window runs on `fb-ailogic26vrt-3326`; when it ends,
 * the point-back steps in `TTS-POINTBACK.md` apply again.
 */

import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from "firebase/app-check";
import { getAI, GoogleAIBackend, type AI } from "firebase/ai";
import quotaConfig from "../quota-firebase-config.json";

/** Quota project id. TTS/image requests carry this in the URL path. */
export const QUOTA_PROJECT_ID = "fb-ailogic26vrt-3326";

export interface QuotaHandles {
  app: FirebaseApp;
  ai: AI;
  appCheck: AppCheck | null;
}

/** True when the staged quota config has the fields AI calls need. */
export function isQuotaConfigured(): boolean {
  const cfg = quotaConfig as Partial<Record<string, unknown>>;
  return (
    typeof cfg.apiKey === "string" &&
    cfg.apiKey.length > 0 &&
    typeof cfg.projectId === "string" &&
    cfg.projectId.length > 0 &&
    typeof cfg.appId === "string" &&
    cfg.appId.length > 0
  );
}

let cached: QuotaHandles | null = null;

/**
 * Initialize the quota app exactly once. Throws only when called
 * without configuration — callers must check `isQuotaConfigured()`
 * first and degrade gracefully (TTS never blocks a reading). A
 * missing App Check site key, or a non-DOM caller (Node, tests)
 * where reCAPTCHA cannot run, never throws either: the handle comes
 * back with `appCheck: null` and TTS degrades to its voice note
 * if the backend rejects the call.
 */
export function getQuotaAI(): QuotaHandles {
  if (cached) return cached;

  if (!isQuotaConfigured()) {
    throw new Error(
      "Quota project is not configured. See TTS-POINTBACK.md.",
    );
  }

  // Named instance: the default app (local-sky-horoscope) is owned
  // by firebase.ts.
  const app = initializeApp(quotaConfig, "quota");

  // App Check (reCAPTCHA Enterprise), mirroring firebase.ts: the
  // quota backend rejects calls without a valid token. The
  // `typeof window` guard keeps Node callers (tests) safe; in a
  // browser this behaves exactly like the live app's block.
  let appCheck: AppCheck | null = null;
  const siteKey = import.meta.env.VITE_QUOTA_APPCHECK_SITE_KEY as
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
      "[brass-booth] VITE_QUOTA_APPCHECK_SITE_KEY is unset; quota AI calls need a reCAPTCHA Enterprise site key in production.",
    );
  }

  // Firebase AI Logic, Gemini Developer API backend. Regular (cached,
  // fail-open) App Check tokens: while enforcement is off, limited-use
  // tokens buy nothing — a failed mint (e.g. a 403 from the reCAPTCHA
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
