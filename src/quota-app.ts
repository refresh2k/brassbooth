/**
 * Sprint 2 quota project connection for Brassmaster TTS.
 *
 * A SECOND FirebaseApp instance ("quota") used ONLY for Gemini TTS
 * calls, so speech synthesis consumes the Sprint 2 quota project's
 * quota instead of the live project's free tier. Hosting, Firestore,
 * App Check, and all text generation stay on `local-sky-horoscope`
 * (see `firebase.ts`) — this module never touches those.
 *
 * Config is read from `quota-firebase-config.json` at the repo root
 * (bundled at build time); the values are never hard-coded here.
 *
 * The quota project is DELETED Mon Nov 23, 2026 at midnight PT. See
 * `TTS-POINTBACK.md` for the exact steps to point AI calls back at
 * `local-sky-horoscope` afterwards.
 */

import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAI, GoogleAIBackend, type AI } from "firebase/ai";
import quotaConfig from "../quota-firebase-config.json";

/** Sprint 2 quota project id. TTS requests carry this in the URL path. */
export const QUOTA_PROJECT_ID = "fbailogic26vrt-3063";

export interface QuotaHandles {
  app: FirebaseApp;
  ai: AI;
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
 * first and degrade gracefully (TTS never blocks a reading).
 */
export function getQuotaAI(): QuotaHandles {
  if (cached) return cached;

  if (!isQuotaConfigured()) {
    throw new Error(
      "Quota project is not configured. See TTS-POINTBACK.md.",
    );
  }

  // Named instance: the default app (local-sky-horoscope) is owned
  // by firebase.ts. No App Check here — the quota project has no
  // reCAPTCHA key and existing App Check behavior stays untouched.
  const app = initializeApp(quotaConfig, "quota");
  const ai = getAI(app, { backend: new GoogleAIBackend() });

  cached = { app, ai };
  return cached;
}
