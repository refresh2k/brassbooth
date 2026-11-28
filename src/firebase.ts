/**
 * Firebase bootstrap for The Brass Booth.
 *
 * All AI inference goes through Firebase AI Logic (`firebase/ai`).
 * There are no direct model calls anywhere in this codebase.
 *
 * Configuration comes from `VITE_FIREBASE_*` env vars (see `.env.example`).
 * When they are absent the app still loads and reports "not configured"
 * instead of crashing, so the scaffold + Nano check stay verifiable
 * before the Firebase project exists.
 */

import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from "firebase/app-check";
import { getAI, GoogleAIBackend, type AI } from "firebase/ai";
import { getFirestore, type Firestore } from "firebase/firestore";

export interface FirebaseHandles {
  app: FirebaseApp;
  ai: AI;
  db: Firestore;
  appCheck: AppCheck | null;
}

declare global {
  interface Window {
    FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
  }
}

function readConfig(): Record<string, string> | null {
  const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as
      | string
      | undefined,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
    appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
  };
  if (!config.apiKey || !config.projectId || !config.appId) return null;
  return config as Record<string, string>;
}

/** True when Firebase web config is present in the environment. */
export function isFirebaseConfigured(): boolean {
  return readConfig() !== null;
}

let cached: FirebaseHandles | null = null;

/**
 * Initialize Firebase exactly once. Throws only when called without
 * configuration — callers must check `isFirebaseConfigured()` first and
 * degrade gracefully.
 */
export function getFirebase(): FirebaseHandles {
  if (cached) return cached;

  const config = readConfig();
  if (!config) {
    // Setup instructions stay in comments/dev docs — see .env.example.
    throw new Error("The cloud service isn't set up on this device.");
  }

  const app = initializeApp(config);

  // App Check (reCAPTCHA Enterprise). In dev the SDK mints a debug
  // token you register in the console; set VITE_APPCHECK_DEBUG_TOKEN
  // to keep one stable token across resets instead of churning.
  let appCheck: AppCheck | null = null;
  const siteKey = import.meta.env.VITE_APPCHECK_SITE_KEY as string | undefined;
  if (import.meta.env.DEV && typeof window !== "undefined") {
    window.FIREBASE_APPCHECK_DEBUG_TOKEN =
      (import.meta.env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined) || true;
  }
  if (siteKey) {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } else if (!import.meta.env.DEV) {
    console.warn(
      "[brass-booth] VITE_APPCHECK_SITE_KEY is unset; App Check enforcement needs a reCAPTCHA Enterprise site key in production.",
    );
  }

  // Firebase AI Logic, Gemini Developer API backend. Regular (cached,
  // fail-open) App Check tokens: while enforcement is off, limited-use
  // tokens buy nothing — a failed mint (e.g. a 403 from the reCAPTCHA
  // Enterprise exchange) throws inside the request and breaks readings
  // that the backend would happily serve. Re-enable limited-use tokens
  // (replay protection) when enforcement goes on.
  const ai = getAI(app, {
    backend: new GoogleAIBackend(),
    useLimitedUseAppCheckTokens: false,
  });
  const db = getFirestore(app);

  cached = { app, ai, db, appCheck };
  return cached;
}
