/**
 * Oracle picker: the Oracle tab answers through one of two
 * presentations. Ouija board (default) keeps the current spelling
 * behavior; the crystal ball reveals the same answer in an orb.
 * The choice persists on this device, like the deck picker.
 */

export type OracleId = "ouija" | "crystal";

export interface OracleMeta {
  id: OracleId;
  name: string;
  blurb: string;
}

export const ORACLES: OracleMeta[] = [
  {
    id: "ouija",
    name: "Ouija board",
    blurb: "The planchette spells it out.",
  },
  {
    id: "crystal",
    name: "Crystal ball",
    blurb: "The answer forms in the mist.",
  },
];

const ORACLE_KEY = "brass-booth-oracle";

export function getOracle(): OracleId {
  try {
    const v = localStorage.getItem(ORACLE_KEY);
    if (v === "ouija" || v === "crystal") {
      return v;
    }
  } catch {
    // ignore
  }
  return "ouija";
}

export function setOracle(id: OracleId): void {
  try {
    localStorage.setItem(ORACLE_KEY, id);
  } catch {
    // ignore
  }
}
