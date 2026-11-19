import { afterEach, describe, expect, it } from "vitest";
import { checkNanoAvailability } from "./nano";

const G = globalThis as Record<string, unknown>;
const REAL_LM = G.LanguageModel;
const REAL_AI = G.ai;

afterEach(() => {
  if (REAL_LM === undefined) delete G.LanguageModel;
  else G.LanguageModel = REAL_LM;
  if (REAL_AI === undefined) delete G.ai;
  else G.ai = REAL_AI;
});

describe("checkNanoAvailability", () => {
  it("detects a class-shaped LanguageModel global", async () => {
    // LanguageModel is a class (typeof 'function'), not a plain object.
    G.LanguageModel = class {
      static async availability(): Promise<string> {
        return "available";
      }
    };
    const report = await checkNanoAvailability();
    expect(report.status).toBe("available");
    expect(report.api).toBe("language-model");
  });

  it("detects an object-shaped LanguageModel global", async () => {
    G.LanguageModel = { availability: async () => "downloadable" };
    const report = await checkNanoAvailability();
    expect(report.status).toBe("downloadable");
  });

  it("falls back to window.ai when LanguageModel is absent", async () => {
    delete G.LanguageModel;
    G.ai = {
      languageModel: { capabilities: async () => ({ available: "readily" }) },
    };
    const report = await checkNanoAvailability();
    expect(report.status).toBe("available");
    expect(report.api).toBe("window.ai");
  });

  it("reports unavailable when no API exists, never throwing", async () => {
    delete G.LanguageModel;
    delete G.ai;
    const report = await checkNanoAvailability();
    expect(report.status).toBe("unavailable");
    expect(report.api).toBe("none");
  });
});
