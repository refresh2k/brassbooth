import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildFullInput,
  buildHouseInput,
  buildPlanetInput,
} from "./chart-view";
import { cleanGeneratedText } from "./clean-text";
import {
  __setCloudFetchForTests,
  __setCloudTimeoutForTests,
  cloudGenerate,
  cloudGeneratePro,
  CloudTimeoutError,
  FLASH_MODEL,
  friendlyCloudError,
  GENERATE_TIMEOUT_MS,
  LeakyInputError,
  PRO_MODEL,
  type CloudReading,
} from "./cloud";
import { DECK } from "./deck";
import { computeChart } from "./ephemeris";
import { buildOuijaInput } from "./ouija-view";
import { reflectionPrompt, SUMMARY_PROMPT } from "./summary";
import { buildTarotInput } from "./tarot-view";
import { buildHoroscopeInput, computeTransits } from "./transits";
import { NORMAL_VOICE, ROAST_VOICE } from "./voice";

function src(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`./${name}`, import.meta.url)),
    "utf8",
  );
}

// Both Pro failure shapes from the Nov 22 phone reports.
const FETCH_FAILURE =
  "AI: Error fetching from " +
  "https://firebasevertexai.googleapis.com/v1beta/projects/local-sky-horoscope/models/gemini-4-hydrogen:generateContent: " +
  "Failed to fetch (AI/error)";
const HIGH_DEMAND =
  "[500] This model is currently experiencing high demand. Spikes in " +
  "demand are usually temporary. Please try again later. (AI/fetch-error)";

function flashReading(text = "Flash wrote this reading."): CloudReading {
  return { text, inferenceSource: "in_cloud", model: FLASH_MODEL };
}

afterEach(() => {
  __setCloudFetchForTests(null);
  __setCloudTimeoutForTests(null);
});

describe("cleanGeneratedText", () => {
  it("strips the reported opening stage direction", () => {
    const dirty =
      "*Clanks, hisses, and spins a dented brass wheel* Ah, the 10th " +
      "House Sun in Gemini lights up your chart.";
    const clean = cleanGeneratedText(dirty);
    expect(clean).not.toContain("*");
    expect(clean.startsWith("Ah, the 10th House")).toBe(true);
    expect(clean).toBe(
      "Ah, the 10th House Sun in Gemini lights up your chart.",
    );
  });

  it("removes mid-text asides without breaking the sentence", () => {
    expect(
      cleanGeneratedText(
        "The Moon rises *with a soft hiss* over the water, and Mars " +
          "*clanks and spins* behind it.",
      ),
    ).toBe("The Moon rises over the water, and Mars behind it.");
  });

  it("repairs punctuation spacing left by a removal", () => {
    expect(cleanGeneratedText("Welcome *ah* , seeker.")).toBe(
      "Welcome, seeker.",
    );
  });

  it("strips a leading aside in parentheses or brackets", () => {
    expect(cleanGeneratedText("(spins a dented wheel) Ah, seeker.")).toBe(
      "Ah, seeker.",
    );
    expect(cleanGeneratedText("[clanks loudly] Ah, seeker.")).toBe(
      "Ah, seeker.",
    );
  });

  it("removes stray asterisk characters", () => {
    expect(cleanGeneratedText("Venus * shines bright.")).toBe(
      "Venus shines bright.",
    );
  });

  it("leaves legitimate mid-text parentheses alone", () => {
    const prose = "Your Saturn return (around age 29) marks a threshold.";
    expect(cleanGeneratedText(prose)).toBe(prose);
  });

  it("leaves ordinary prose untouched", () => {
    const prose =
      "Ah, the 10th House Sun in Gemini lights up your chart. " +
      "Steady work pays off.";
    expect(cleanGeneratedText(prose)).toBe(prose);
  });

  it("collapses blank lines left by removed asides", () => {
    expect(
      cleanGeneratedText("First line.\n\n*Hisses and spins*\n\nSecond line."),
    ).toBe("First line.\n\nSecond line.");
  });

  it("renders a saved reading containing an aside clean", () => {
    // Display sites pass stored Reading.text through this cleaner.
    expect(
      cleanGeneratedText(
        "*Clanks, hisses, and spins a dented brass wheel* Ah, the 10th " +
          "House Sun (in Gemini) opens your reading.",
      ),
    ).toBe("Ah, the 10th House Sun (in Gemini) opens your reading.");
  });

  it("applies the cleaner where saved readings are displayed", () => {
    for (const name of [
      "chart-view.ts",
      "today-view.ts",
      "tarot-view.ts",
      "calendar-view.ts",
      "readings.ts",
    ]) {
      const body = src(name);
      expect(body, `${name} imports the cleaner`).toContain(
        'from "./clean-text"',
      );
      expect(body, `${name} applies the cleaner`).toContain(
        "cleanGeneratedText(",
      );
    }
  });
});

describe("prompt instruction (no stage directions)", () => {
  it("rides in every reading and summary prompt", () => {
    const chart = computeChart({
      utc: new Date("1990-06-15T17:00:00Z"),
      latitude: 30.3115,
      longitude: -92.0385,
    });
    const sky = computeTransits(new Date("2026-11-12T12:00:00Z"));
    const prompts: Array<[string, string]> = [
      ["horoscope", buildHoroscopeInput("s", sky, "2026-11-12", ROAST_VOICE)],
      ["tarot", buildTarotInput("- Steady.", DECK.slice(0, 3), ROAST_VOICE)],
      ["planet", buildPlanetInput(chart, chart.bodies[0], null, ROAST_VOICE)],
      ["house", buildHouseInput(1, 0, [], null, ROAST_VOICE)],
      ["full", buildFullInput(chart, null, ROAST_VOICE)],
      ["ouija", buildOuijaInput("Should I?", true)],
      ["summary", SUMMARY_PROMPT],
      ["reflection", reflectionPrompt("- Steady through work strain.")],
      ["normal-voice", NORMAL_VOICE],
      ["roast-voice", ROAST_VOICE],
    ];
    for (const [name, prompt] of prompts) {
      expect(prompt, `${name} lacks the instruction`).toContain(
        "no stage directions",
      );
    }
    // Palm and interview prompts are assembled inline from the voice.
    expect(src("palm-view.ts")).toContain("voiceFor(");
    expect(src("interview-view.ts")).toContain("voiceFor(");
  });
});

describe("Pro fallback and timeout", () => {
  it("falls back to Flash on the Nov 22 fetch failure", async () => {
    const seen: string[] = [];
    __setCloudFetchForTests(async (modelId) => {
      seen.push(modelId);
      if (modelId === PRO_MODEL) throw new Error(FETCH_FAILURE);
      return flashReading();
    });
    const reading = await cloudGeneratePro("test input", {
      birth: null,
      screen: "",
    });
    expect(reading.fellBack).toBe(true);
    expect(reading.text).toBe("Flash wrote this reading.");
    expect(seen).toEqual([PRO_MODEL, FLASH_MODEL]);
  });

  it("falls back to Flash on the Nov 22 high-demand 500", async () => {
    __setCloudFetchForTests(async (modelId) => {
      if (modelId === PRO_MODEL) throw new Error(HIGH_DEMAND);
      return flashReading();
    });
    const reading = await cloudGeneratePro("test input", {
      birth: null,
      screen: "",
    });
    expect(reading.fellBack).toBe(true);
    expect(reading.model).toBe(FLASH_MODEL);
  });

  it("still falls back on billing-shape failures", async () => {
    __setCloudFetchForTests(async (modelId) => {
      if (modelId === PRO_MODEL) {
        throw new Error("Permission denied: billing not enabled (403)");
      }
      return flashReading();
    });
    const reading = await cloudGeneratePro("test input", {
      birth: null,
      screen: "",
    });
    expect(reading.fellBack).toBe(true);
  });

  it("times out a stalled Pro attempt and falls back", async () => {
    __setCloudTimeoutForTests(20);
    __setCloudFetchForTests((modelId) => {
      if (modelId === PRO_MODEL) return new Promise<never>(() => {});
      return Promise.resolve(flashReading());
    });
    const reading = await cloudGeneratePro("test input", {
      birth: null,
      screen: "",
    });
    expect(reading.fellBack).toBe(true);
    expect(reading.text).toBe("Flash wrote this reading.");
  }, 10000);

  it("leaves a fast Pro success alone", async () => {
    __setCloudFetchForTests(async (modelId) => ({
      text: "Pro wrote this reading.",
      inferenceSource: "in_cloud",
      model: modelId,
    }));
    const reading = await cloudGeneratePro("test input", {
      birth: null,
      screen: "",
    });
    expect(reading.fellBack).toBe(false);
    expect(reading.model).toBe(PRO_MODEL);
    expect(reading.text).toBe("Pro wrote this reading.");
  });

  it("surfaces the Flash error when both attempts fail", async () => {
    __setCloudFetchForTests(async (modelId) => {
      if (modelId === PRO_MODEL) throw new Error(FETCH_FAILURE);
      throw new Error("flash is down too");
    });
    await expect(
      cloudGeneratePro("test input", { birth: null, screen: "" }),
    ).rejects.toThrow("flash is down too");
  });

  it("falls back when the Pro reply is cut off mid-thought", async () => {
    __setCloudFetchForTests(async (modelId) => {
      if (modelId === PRO_MODEL) {
        return {
          text: "Your ambition isn’t",
          inferenceSource: "in_cloud",
          model: modelId,
          finishReason: "length",
        };
      }
      return { ...flashReading(), finishReason: "stop" };
    });
    const reading = await cloudGeneratePro("test input", {
      birth: null,
      screen: "",
    });
    expect(reading.fellBack).toBe(true);
    expect(reading.text).toBe("Flash wrote this reading.");
  });

  it("refuses a reading both attempts cut off", async () => {
    __setCloudFetchForTests(async (modelId) => ({
      text: "Cut off mid-thought",
      inferenceSource: "in_cloud",
      model: modelId,
      finishReason: "length",
    }));
    await expect(
      cloudGeneratePro("test input", { birth: null, screen: "" }),
    ).rejects.toThrow(/cut off/);
  });

  it("passes the caller's token budget to the fetch", async () => {
    const seen: (number | undefined)[] = [];
    __setCloudFetchForTests(async (_modelId, _input, maxTokens) => {
      seen.push(maxTokens);
      return flashReading();
    });
    await cloudGeneratePro("test input", {
      birth: null,
      screen: "",
      maxTokens: 3072,
    });
    expect(seen).toEqual([3072]);
  });

  it("cleans model text at the generation boundary", async () => {
    __setCloudFetchForTests(async (modelId) => ({
      text: "*Spins a dented wheel* Hello there.",
      inferenceSource: "in_cloud",
      model: modelId,
    }));
    const reading = await cloudGenerate("test input", {
      birth: null,
      screen: "",
    });
    expect(reading.text).toBe("Hello there.");
  });

  it("caps every generation attempt at 180 seconds", () => {
    expect(GENERATE_TIMEOUT_MS).toBe(180000);
  });

  it("raises the timeout error on a stalled Flash attempt", async () => {
    __setCloudTimeoutForTests(20);
    __setCloudFetchForTests(() => new Promise<never>(() => {}));
    await expect(
      cloudGenerate("test input", { birth: null, screen: "" }),
    ).rejects.toBeInstanceOf(CloudTimeoutError);
  }, 10000);

  it("surfaces Flash failures as-is with no retry", async () => {
    let calls = 0;
    __setCloudFetchForTests(async () => {
      calls++;
      throw new Error("boom-500");
    });
    await expect(
      cloudGenerate("test input", { birth: null, screen: "" }),
    ).rejects.toThrow("boom-500");
    expect(calls).toBe(1);
  });

  it("screens leaks before any generation attempt", async () => {
    let calls = 0;
    __setCloudFetchForTests(async (modelId) => {
      calls++;
      return { text: "x", inferenceSource: "in_cloud", model: modelId };
    });
    await expect(
      cloudGeneratePro("test input", { birth: null, screen: "Steady since 1990." }),
    ).rejects.toBeInstanceOf(LeakyInputError);
    expect(calls).toBe(0);
  });
});

describe("friendlyCloudError plain language", () => {
  it("renders timeouts in plain language", () => {
    expect(friendlyCloudError(new CloudTimeoutError(45000))).toBe(
      "The reading took too long and timed out — check your connection and try again.",
    );
    expect(friendlyCloudError(new Error("request timed out"))).toBe(
      "The reading took too long and timed out — check your connection and try again.",
    );
  });

  it("renders fetch failures in plain language without leaking SDK strings", () => {
    for (const shape of [
      FETCH_FAILURE,
      HIGH_DEMAND,
      "AI: Error fetching from https://example.com/x (AI/error)",
    ]) {
      const friendly = friendlyCloudError(new Error(shape));
      expect(friendly).toBe(
        "Couldn't reach the reading service — check your connection and try again.",
      );
      expect(friendly).not.toContain("https://");
      expect(friendly).not.toContain("(AI/");
    }
  });
});
