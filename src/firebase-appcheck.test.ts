import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

// Mirror of quota-app.test.ts for the live app (the readings path):
// mock the SDK boundary and assert the wiring logic.
vi.mock("firebase/app-check", () => ({
  initializeAppCheck: vi.fn(() => ({ mockedAppCheck: true })),
  ReCaptchaEnterpriseProvider: vi.fn(),
}));

vi.mock("firebase/ai", () => ({
  getAI: vi.fn(() => ({ mockedAI: true })),
  GoogleAIBackend: vi.fn(),
}));

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

const FIREBASE_SRC = src("firebase.ts");

function stubFirebaseEnv(): void {
  vi.stubEnv("VITE_FIREBASE_API_KEY", "test-api-key");
  vi.stubEnv("VITE_FIREBASE_PROJECT_ID", "test-project");
  vi.stubEnv("VITE_FIREBASE_APP_ID", "test-app-id");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
});

describe("live App Check wiring", () => {
  it("does NOT use limited-use App Check tokens (fail-open while unenforced)", () => {
    // Limited-use mint failures throw inside the AI request and break
    // readings the unenforced backend would happily serve — see the
    // comment at the getAI call in firebase.ts.
    expect(FIREBASE_SRC).toContain("useLimitedUseAppCheckTokens: false");
    expect(FIREBASE_SRC).not.toContain("appCheck !== null");
  });

  it("initializes App Check on the live app and requests fail-open tokens", async () => {
    stubFirebaseEnv();
    vi.stubEnv("VITE_APPCHECK_SITE_KEY", "test-site-key");
    vi.resetModules();
    const appCheckMod = await import("firebase/app-check");
    const aiMod = await import("firebase/ai");
    const { getFirebase } = await import("./firebase");

    const { app, ai, appCheck } = getFirebase();

    expect(app.options.projectId).toBe("test-project");
    expect(appCheck).toEqual({ mockedAppCheck: true });
    expect(appCheckMod.ReCaptchaEnterpriseProvider).toHaveBeenCalledWith(
      "test-site-key",
    );
    const initMock = vi.mocked(appCheckMod.initializeAppCheck);
    expect(initMock).toHaveBeenCalledTimes(1);
    expect(initMock.mock.calls[0][0]).toBe(app);
    expect(initMock.mock.calls[0][1].isTokenAutoRefreshEnabled).toBe(true);
    expect(aiMod.getAI).toHaveBeenCalledWith(
      app,
      expect.objectContaining({ useLimitedUseAppCheckTokens: false }),
    );
    expect(ai).toEqual({ mockedAI: true });
  });
});
