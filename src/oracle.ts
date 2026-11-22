/**
 * Oracle picker: the Oracle tab answers through one of three
 * presentations. Ouija board (default) keeps the current spelling
 * behavior; the crystal ball reveals the same answer in an orb;
 * Ask the Brassmaster answers directly in his own voice.
 * The choice persists on this device, like the deck picker.
 */

export type OracleId = "ouija" | "crystal" | "brassmaster";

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
  {
    id: "brassmaster",
    name: "Ask the Brassmaster",
    blurb: "He answers you himself, face to face.",
  },
];

const ORACLE_KEY = "brass-booth-oracle";

export function getOracle(): OracleId {
  try {
    const v = localStorage.getItem(ORACLE_KEY);
    if (v === "ouija" || v === "crystal" || v === "brassmaster") {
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
