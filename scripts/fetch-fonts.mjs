import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync("/tmp/gfonts.css", "utf8");
const outDir = join(root, "public", "fonts");
mkdirSync(outDir, { recursive: true });

// Split into comment + @font-face block pairs, keep latin + latin-ext only.
const blocks = css.match(/\/\* [a-z-]+ \*\/\s*@font-face \{[^}]+\}/g) ?? [];
const kept = blocks.filter(
  (b) => b.startsWith("/* latin */") || b.startsWith("/* latin-ext */"),
);

console.log(`keeping ${kept.length} of ${blocks.length} blocks`);

const urlOf = (b) => b.match(/url\((https:[^)]+\.woff2)\)/)?.[1];
const urls = [...new Set(kept.map(urlOf).filter(Boolean))];
console.log(`downloading ${urls.length} files`);

// Filename -> URL map, derived from family/weight/style/subset for stable names.
const out = [];
let i = 0;
const seen = new Map();
for (const b of kept) {
  const url = urlOf(b);
  const family = b.match(/font-family: '([^']+)'/)?.[1] ?? "unknown";
  const weight = b.match(/font-weight: (\d+)/)?.[1] ?? "400";
  const style = b.match(/font-style: ([a-z]+)/)?.[1] ?? "normal";
  const subset = b.match(/\/\* ([a-z-]+) \*\//)?.[1] ?? "latin";
  const slug =
    `${family.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${weight}-${style}-${subset}.woff2`;
  if (!seen.has(url)) {
    seen.set(url, slug);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`fetch ${url}: ${res.status}`);
    writeFileSync(join(outDir, slug), Buffer.from(await res.arrayBuffer()));
    i++;
  }
  out.push(b.replace(url, `./${seen.get(url)}`));
}
writeFileSync(
  join(outDir, "fonts.css"),
  `/* Self-hosted Google Fonts (latin + latin-ext). Generated ${new Date().toISOString().slice(0, 10)}. */\n` +
    out.join("\n\n") +
    "\n",
);
console.log(`wrote ${i} files + fonts.css`);
