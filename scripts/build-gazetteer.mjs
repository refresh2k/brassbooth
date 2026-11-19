#!/usr/bin/env node
/**
 * Build the The Brass Booth offline gazetteer.
 *
 * Sources (downloaded once into scripts/.cache):
 * - US cities: SimpleMaps free US cities CSV (~37k rows, lat/lon/tz/pop).
 * - World cities: GeoNames cities15000 (pop > 15k), US rows excluded
 *   (covered by SimpleMaps), with country + admin1 names resolved.
 * - US ZIP codes: GeoNames US postal codes (~41.5k rows, lat/lon);
 *   timezones inherited from the nearest US city at build time.
 *
 * Output: compact dictionary-encoded JSON in src/geo-data/, imported
 * lazily by the picker. No network at runtime — ever.
 *
 * Usage: node scripts/build-gazetteer.mjs
 */
import { execFileSync } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(ROOT, "scripts", ".cache");
const OUT = join(ROOT, "src", "geo-data");

const SOURCES = {
  uscities: {
    url: "https://simplemaps.com/static/data/us-cities/uscities.csv",
    file: "uscities.csv",
  },
  cities15000: {
    url: "https://download.geonames.org/export/dump/cities15000.zip",
    file: "cities15000.zip",
    member: "cities15000.txt",
  },
  uszip: {
    url: "https://download.geonames.org/export/zip/US.zip",
    file: "US.zip",
    member: "US.txt",
  },
  countryInfo: {
    url: "https://download.geonames.org/export/dump/countryInfo.txt",
    file: "countryInfo.txt",
  },
  admin1: {
    url: "https://download.geonames.org/export/dump/admin1CodesASCII.txt",
    file: "admin1CodesASCII.txt",
  },
};

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`fetch ${url}: ${res.status}`);
  await pipeline(res.body, createWriteStream(dest));
}

async function ensureSources() {
  await mkdir(CACHE, { recursive: true });
  const { existsSync } = await import("node:fs");
  for (const [name, s] of Object.entries(SOURCES)) {
    const dest = join(CACHE, s.file);
    if (existsSync(dest)) {
      console.log(`cache hit: ${s.file}`);
      continue;
    }
    console.log(`download: ${s.url}`);
    await download(s.url, dest);
    console.log(`  ok (${name})`);
  }
  for (const s of Object.values(SOURCES)) {
    if (!s.member) continue;
    const txt = join(CACHE, s.member);
    const { existsSync } = await import("node:fs");
    if (!existsSync(txt)) {
      execFileSync("unzip", ["-o", "-q", join(CACHE, s.file), s.member], {
        cwd: CACHE,
      });
    }
  }
}

/** Minimal quoted-CSV parser (quotes, doubled quotes, CRLF). */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      field = "";
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
    } else if (c !== "\r") {
      field += c;
    }
  }
  return rows;
}

const round4 = (n) => Math.round(n * 10000) / 10000;
const validLatLon = (lat, lon) =>
  Number.isFinite(lat) &&
  Number.isFinite(lon) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lon) <= 180;

/** Dictionary-encode timezone strings; returns [table, indexOf]. */
function tzTable() {
  const table = [];
  const idx = new Map();
  return {
    table,
    indexOf(tz) {
      let i = idx.get(tz);
      if (i === undefined) {
        i = table.length;
        table.push(tz);
        idx.set(tz, i);
      }
      return i;
    },
  };
}

async function buildUSCities() {
  const text = await readFile(join(CACHE, "uscities.csv"), "utf8");
  const rows = parseCSV(text);
  const head = rows[0];
  const col = Object.fromEntries(head.map((h, i) => [h, i]));
  const seen = new Map();
  let dropped = 0;
  for (const r of rows.slice(1)) {
    const name = r[col.city];
    const ascii = r[col.city_ascii] || name;
    const state = r[col.state_name];
    const lat = Number(r[col.lat]);
    const lon = Number(r[col.lng]);
    const tz = r[col.timezone];
    const pop = Number(r[col.population]) || 0;
    if (!name || !state || !tz || !validLatLon(lat, lon)) {
      dropped++;
      continue;
    }
    const key = `${ascii}|${r[col.state_id]}`;
    const prev = seen.get(key);
    if (!prev || pop > prev.pop) {
      seen.set(key, { name, ascii, sub: state, lat, lon, tz, pop });
    }
  }
  console.log(
    `us-cities: ${seen.size} kept, ${dropped} dropped (missing fields)`,
  );
  return [...seen.values()].sort((a, b) =>
    a.ascii.localeCompare(b.ascii),
  );
}

async function buildWorldCities() {
  const countries = new Map();
  for (const line of (await readFile(join(CACHE, "countryInfo.txt"), "utf8")).split("\n")) {
    if (line.startsWith("#") || !line.trim()) continue;
    const f = line.split("\t");
    countries.set(f[0], f[4]);
  }
  const admin1 = new Map();
  for (const line of (await readFile(join(CACHE, "admin1CodesASCII.txt"), "utf8")).split("\n")) {
    if (!line.trim()) continue;
    const f = line.split("\t");
    admin1.set(f[0], f[2] || f[1]);
  }
  const seen = new Map();
  let dropped = 0;
  let skippedUS = 0;
  for (const line of (await readFile(join(CACHE, "cities15000.txt"), "utf8")).split("\n")) {
    if (!line.trim()) continue;
    const f = line.split("\t");
    const cc = f[8];
    if (cc === "US") {
      skippedUS++;
      continue;
    }
    const name = f[1];
    const ascii = f[2] || name;
    const lat = Number(f[4]);
    const lon = Number(f[5]);
    const pop = Number(f[14]) || 0;
    const tz = f[17];
    const country = countries.get(cc) || cc;
    const adm = admin1.get(`${cc}.${f[10]}`);
    if (!name || !tz || !validLatLon(lat, lon)) {
      dropped++;
      continue;
    }
    const sub = adm && adm !== name ? `${adm}, ${country}` : country;
    const key = `${ascii}|${f[10]}|${cc}`;
    const prev = seen.get(key);
    if (!prev || pop > prev.pop) {
      seen.set(key, { name, ascii, sub, lat, lon, tz, pop });
    }
  }
  console.log(
    `world-cities: ${seen.size} kept, ${skippedUS} US skipped, ${dropped} dropped`,
  );
  return [...seen.values()].sort((a, b) => a.ascii.localeCompare(b.ascii));
}

/** 1° grid index for nearest-city lookup. */
function gridIndex(cities) {
  const grid = new Map();
  const key = (la, lo) => `${la},${lo}`;
  cities.forEach((c) => {
    const k = key(Math.floor(c.lat), Math.floor(c.lon));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(c);
  });
  return (lat, lon) => {
    const la0 = Math.floor(lat);
    const lo0 = Math.floor(lon);
    let best = null;
    let bestD = Infinity;
    for (let r = 0; r <= 6 && !best; r++) {
      for (let dla = -r; dla <= r; dla++) {
        for (let dlo = -r; dlo <= r; dlo++) {
          if (Math.max(Math.abs(dla), Math.abs(dlo)) !== r) continue;
          for (const c of grid.get(key(la0 + dla, lo0 + dlo)) || []) {
            const d =
              (c.lat - lat) * (c.lat - lat) +
              (c.lon - lon) * (c.lon - lon);
            if (d < bestD) {
              bestD = d;
              best = c;
            }
          }
        }
      }
    }
    return best;
  };
}

/** Remote Pacific ZIPs with no nearby city: explicit timezones. */
const REMOTE_ZIP_TZ = {
  96898: "Pacific/Wake",
  96960: "Pacific/Majuro",
  96970: "Pacific/Kwajalein",
};

async function buildZips(usCities) {
  const nearest = gridIndex(usCities);
  const rows = [];
  let dropped = 0;
  const gaps = [];
  for (const line of (await readFile(join(CACHE, "US.txt"), "utf8")).split("\n")) {
    if (!line.trim()) continue;
    const f = line.split("\t");
    const zip = f[1];
    const lat = Number(f[9]);
    const lon = Number(f[10]);
    if (!/^\d{5}$/.test(zip) || !validLatLon(lat, lon)) {
      dropped++;
      continue;
    }
    const explicit = REMOTE_ZIP_TZ[zip];
    if (!f[4] && !explicit) {
      // Military post office (APO/FPO/DPO) with junk coords — no
      // meaningful birthplace timezone. Manual fallback covers these.
      dropped++;
      continue;
    }
    const near = explicit ? null : nearest(lat, lon);
    if (!explicit && !near) {
      dropped++;
      continue;
    }
    const tz = explicit || near.tz;
    const gapKm = explicit
      ? 0
      : Math.sqrt((near.lat - lat) ** 2 + (near.lon - lon) ** 2) * 111;
    gaps.push({ zip, km: gapKm, tz });
    rows.push({ zip, label: `${f[2]}, ${f[4]}`, lat, lon, tz });
  }
  rows.sort((a, b) => (a.zip < b.zip ? -1 : 1));
  gaps.sort((a, b) => b.km - a.km);
  console.log(`us-zips: ${rows.length} kept, ${dropped} dropped`);
  console.log(
    "widest gaps:",
    gaps
      .slice(0, 8)
      .map((g) => `${g.zip} ${g.km.toFixed(0)}km ${g.tz}`)
      .join(", "),
  );
  return rows;
}

async function writeJSON(name, payload) {
  await mkdir(OUT, { recursive: true });
  const json = JSON.stringify(payload);
  await writeFile(join(OUT, name), json);
  const gz = gzipSync(json, { level: 9 }).length;
  console.log(
    `${name}: ${(json.length / 1024).toFixed(0)} KB raw, ${(gz / 1024).toFixed(0)} KB gzip-9`,
  );
  return { raw: json.length, gzip: gz };
}

async function main() {
  await ensureSources();
  const us = await buildUSCities();
  const world = await buildWorldCities();
  const zips = await buildZips(us);

  const encodeCities = (list) => {
    const t = tzTable();
    return {
      v: 1,
      tz: t.table,
      rows: list.map((c) => [
        c.name,
        c.sub,
        round4(c.lat),
        round4(c.lon),
        t.indexOf(c.tz),
        c.pop,
      ]),
    };
  };
  const zt = tzTable();
  const sizes = {};
  sizes.usCities = await writeJSON("us-cities.json", encodeCities(us));
  sizes.worldCities = await writeJSON("world-cities.json", encodeCities(world));
  sizes.usZips = await writeJSON("us-zips.json", {
    v: 1,
    tz: zt.table,
    rows: zips.map((z) => [
      z.zip,
      z.label,
      round4(z.lat),
      round4(z.lon),
      zt.indexOf(z.tz),
    ]),
  });
  const totalGzip = sizes.usCities.gzip + sizes.worldCities.gzip + sizes.usZips.gzip;
  console.log(
    `total gzip: ${(totalGzip / 1024).toFixed(0)} KB (target < 2048 KB)`,
  );
  await writeFile(
    join(OUT, "build-meta.json"),
    JSON.stringify(
      {
        builtAt: new Date().toISOString(),
        counts: {
          usCities: us.length,
          worldCities: world.length,
          usZips: zips.length,
        },
        bytes: sizes,
        totalGzip,
      },
      null,
      2,
    ),
  );
  if (totalGzip > 2048 * 1024) {
    console.error("OVER BUDGET: total gzip exceeds 2 MB");
    process.exit(1);
  }
}

await main();
