import { afterEach, describe, expect, it } from "vitest";
import { ORACLES, getOracle, setOracle } from "./oracle";

function stubStorage(initial: Record<string, string> = {}): void {
  const data = new Map(Object.entries(initial));
  const stub = {
    getItem: (k: string): string | null => data.get(k) ?? null,
    setItem: (k: string, v: string): void => {
      data.set(k, v);
    },
    removeItem: (k: string): void => {
      data.delete(k);
    },
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: stub,
    writable: true,
    configurable: true,
  });
}

afterEach(() => {
  // Back to the bare-node state: no localStorage at all.
  Reflect.deleteProperty(globalThis, "localStorage");
});

describe("oracle picker", () => {
  it("lists the three oracles, Ouija first", () => {
    expect(ORACLES.map((o) => o.id)).toEqual([
      "ouija",
      "crystal",
      "brassmaster",
    ]);
    expect(ORACLES.map((o) => o.name)).toEqual([
      "Ouija board",
      "Crystal ball",
      "Brassmaster",
    ]);
  });

  it("labels the Brassmaster option without the Ask prefix", () => {
    const entry = ORACLES.find((o) => o.id === "brassmaster")!;
    expect(entry.name).toBe("Brassmaster");
    expect(entry.blurb).toBe("He answers you himself, face to face.");
  });

  it("gives every oracle a unique id", () => {
    const ids = ORACLES.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("defaults to the crystal ball", () => {
    expect(getOracle()).toBe("crystal");
  });

  it("falls back to the crystal ball on an unknown stored value", () => {
    stubStorage({ "brass-booth-oracle": "magic-8-ball" });
    expect(getOracle()).toBe("crystal");
  });

  it("persists the crystal choice like the deck picker", () => {
    stubStorage();
    setOracle("crystal");
    expect(getOracle()).toBe("crystal");
    setOracle("ouija");
    expect(getOracle()).toBe("ouija");
  });

  it("round-trips the Brassmaster choice", () => {
    stubStorage();
    setOracle("brassmaster");
    expect(getOracle()).toBe("brassmaster");
  });
});
