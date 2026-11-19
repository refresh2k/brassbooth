/**
 * Offline gazetteer search. All data ships with the app and is searched
 * in memory — the birthplace path makes zero network calls, so it works
 * in airplane mode and no birthplace ever leaves the device.
 */

export type GeoKind = "us-city" | "world-city" | "zip";

export interface GeoHit {
  kind: GeoKind;
  /** Display name: city name or ZIP code. */
  name: string;
  /** Disambiguator: state / admin+country / place. */
  sub: string;
  latitude: number;
  longitude: number;
  tz: string;
  population: number;
}

interface CityFile {
  v: number;
  tz: string[];
  rows: [string, string, number, number, number, number][];
}

interface ZipFile {
  v: number;
  tz: string[];
  rows: [string, string, number, number, number][];
}

interface Indexed {
  hits: GeoHit[];
  folded: string[];
}

let indexPromise: Promise<{ cities: Indexed; zips: Indexed }> | null = null;

function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function indexCities(files: CityFile[], kinds: GeoKind[]): Indexed {
  const hits: GeoHit[] = [];
  const folded: string[] = [];
  files.forEach((file, fi) => {
    for (const [name, sub, lat, lon, tzIdx, pop] of file.rows) {
      hits.push({
        kind: kinds[fi],
        name,
        sub,
        latitude: lat,
        longitude: lon,
        tz: file.tz[tzIdx],
        population: pop,
      });
      folded.push(fold(name));
    }
  });
  return { hits, folded };
}

function indexZips(file: ZipFile): Indexed {
  const hits = file.rows.map(
    ([zip, label, lat, lon, tzIdx]): GeoHit => ({
      kind: "zip",
      name: zip,
      sub: label,
      latitude: lat,
      longitude: lon,
      tz: file.tz[tzIdx],
      population: 0,
    }),
  );
  return { hits, folded: file.rows.map(([zip]) => zip) };
}

/** Load (once) the bundled gazetteer chunks. Local files, no network. */
export function loadGeo(): Promise<{
  cities: Indexed;
  zips: Indexed;
}> {
  if (!indexPromise) {
    indexPromise = Promise.all([
      import("./geo-data/us-cities.json"),
      import("./geo-data/world-cities.json"),
      import("./geo-data/us-zips.json"),
    ]).then(([us, world, zips]) => ({
      cities: indexCities(
        [us.default as CityFile, world.default as CityFile],
        ["us-city", "world-city"],
      ),
      zips: indexZips(zips.default as ZipFile),
    }));
  }
  return indexPromise;
}

interface Scored {
  hit: GeoHit;
  tier: number;
}

/**
 * Type-ahead search. `City, region` queries filter by both parts;
 * all-digit queries search ZIP codes. Results are tiered
 * (prefix > word-start > substring, exact ZIP first) then ranked
 * by population.
 */
export function searchGeo(
  index: { cities: Indexed; zips: Indexed },
  query: string,
  limit = 8,
): GeoHit[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];

  if (/^\d{2,5}$/.test(q)) {
    const out: Scored[] = [];
    for (let i = 0; i < index.zips.hits.length; i++) {
      const zip = index.zips.folded[i];
      if (zip === q) out.push({ hit: index.zips.hits[i], tier: 0 });
      else if (zip.startsWith(q)) out.push({ hit: index.zips.hits[i], tier: 1 });
      if (out.length > 60) break;
    }
    return out
      .sort((a, b) => a.tier - b.tier)
      .slice(0, limit)
      .map((s) => s.hit);
  }

  const [namePart, subPart] = q.split(",").map((s) => s.trim());
  const subQ = subPart ?? "";
  const out: Scored[] = [];
  const { hits, folded } = index.cities;
  for (let i = 0; i < hits.length; i++) {
    const name = folded[i];
    let tier = -1;
    if (name.startsWith(namePart)) tier = 0;
    else if (
      namePart.length >= 3 &&
      name.split(/[\s\-'.]+/).some((w) => w.startsWith(namePart))
    )
      tier = 1;
    else if (namePart.length >= 3 && name.includes(namePart)) tier = 2;
    if (tier < 0) continue;
    if (subQ && !fold(hits[i].sub).includes(subQ)) continue;
    out.push({ hit: hits[i], tier });
  }
  return out
    .sort(
      (a, b) => a.tier - b.tier || b.hit.population - a.hit.population,
    )
    .slice(0, limit)
    .map((s) => s.hit);
}
