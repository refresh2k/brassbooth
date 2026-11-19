import { describe, expect, it } from "vitest";
import { cloudGenerate, friendlyCloudError, LeakyInputError } from "./cloud";
import { DECK, drawCards } from "./deck";
import type { BirthData } from "./store";

const BIRTH: BirthData = {
  dateISO: "1990-06-15",
  timeHHMM: "12:00",
  utcISO: "1990-06-15T17:00:00.000Z",
  offsetHours: -5,
  latitude: 30.3115,
  longitude: -92.0385,
  placeLabel: "Carencro, Louisiana",
};

describe("deck", () => {
  it("holds the full 78", () => {
    expect(DECK).toHaveLength(78);
    expect(DECK.filter((c) => c.arcana === "major")).toHaveLength(22);
    expect(DECK.filter((c) => c.arcana === "minor")).toHaveLength(56);
    expect(new Set(DECK.map((c) => c.id)).size).toBe(78);
  });

  it("maps court cards in Page/Knight/Queen/King order", () => {
    const courts = DECK.filter((c) =>
      /Cups1[1-4]\.jpg$/.test(c.file),
    );
    expect(courts.map((c) => c.name)).toEqual([
      "Page of Cups",
      "Knight of Cups",
      "Queen of Cups",
      "King of Cups",
    ]);
  });

  it("draws deterministically from a seed", () => {
    const a = drawCards("2026-11-12", 3);
    const b = drawCards("2026-11-12", 3);
    expect(a.map((c) => c.id)).toEqual(b.map((c) => c.id));
    expect(new Set(a.map((c) => c.id)).size).toBe(3);
    const c = drawCards("2026-11-13", 3);
    expect(c.map((x) => x.id)).not.toEqual(a.map((x) => x.id));
  });
});

describe("cloud guard", () => {
  it("refuses prompts carrying identifiers without calling the SDK", async () => {
    await expect(
      cloudGenerate("Summary mentioning Carencro.", { birth: BIRTH }),
    ).rejects.toBeInstanceOf(LeakyInputError);
  });

  it("refuses prompts carrying years", async () => {
    await expect(
      cloudGenerate("Since 1990 things changed.", { birth: BIRTH }),
    ).rejects.toBeInstanceOf(LeakyInputError);
  });

  it("renders quota errors human-readable with reset wait", () => {
    expect(
      friendlyCloudError(new Error("[429] quota exceeded. Please retry in 8h59m12s. blah")),
    ).toBe(
      "Free daily quota spent — resets in about 8h59m. " +
        "On-device features (interview, summary, reflection, palm, chart, calendar) keep working.",
    );
    expect(friendlyCloudError(new Error("boom"))).toBe("boom");
    expect(friendlyCloudError("plain")).toBe("plain");
  });

  it("screens only the user-controlled portion", async () => {
    // Today's date in the assembled prompt must not trip the guard;
    // a leak in the screened summary still blocks before any SDK call.
    await expect(
      cloudGenerate("Reading for 2026-11-12. - Steady.", {
        birth: BIRTH,
        screen: "- Steady.",
      }),
    ).rejects.not.toBeInstanceOf(LeakyInputError);
    await expect(
      cloudGenerate("Reading for 2026-11-12.", {
        birth: BIRTH,
        screen: "Steady since 1990.",
      }),
    ).rejects.toBeInstanceOf(LeakyInputError);
  });
});
