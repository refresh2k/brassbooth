#!/usr/bin/env node
/**
 * Batch-generate the 20 crystal & herb specimen images through the
 * repo's quota image path (same Firebase AI Logic call as the custom
 * card back: quota app from quota-firebase-config.json, image model
 * gemini-nano-banana-2.1, IMAGE response modality).
 *
 * Usage:
 *   node scripts/generate-remedy-images.mjs [--only <id>[,<id>...]] [--raw-dir <dir>]
 *
 * Output: raw model PNGs in scripts/remedy-raw/<id>.png (finished,
 * transparent, resized PNGs are produced by step 3 in
 * public/assets/remedies/<id>.png).
 *
 * Account protection (per the run prompt):
 * - minimum 4s between calls plus up to 2s jitter
 * - honor Retry-After on 429/503, exponential backoff from 30s on
 *   429/5xx, hard 15-minute cooldown after 3 consecutive 429s
 * - resumable: skips ids whose finished PNG already passes
 *   verification (scripts/verify-remedy-images.mjs --check <id>)
 *
 * NEVER prints key values: the quota config is read from the repo
 * file and only its presence (not its contents) is logged.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { initializeApp } from "firebase/app";
import { getAI, getGenerativeModel, GoogleAIBackend, ResponseModality } from "firebase/ai";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(HERE);
const RAW_DIR = join(HERE, "remedy-raw");

export const IMAGE_MODEL = "gemini-nano-banana-2.1";

const STYLE_TEMPLATE =
  "Apothecary grimoire specimen portrait: ONE single centered specimen, " +
  "filling the frame, fully in view with nothing cropped, isolated on a " +
  "plain solid very-light-grey studio background, soft even lighting, " +
  "no shadow pooling, no props, no hands, no text, no watermark, " +
  "photorealistic natural-history-plate detail.";

export const REMEDY_PROMPTS = {
  // Crystals — name + true color/habit identifying features.
  amethyst:
    "Amethyst: a handsome natural violet-purple amethyst point cluster, " +
    "glassy hexagonal terminated crystals with white quartz matrix at the base.",
  "rose-quartz":
    "Rose Quartz: a soft milky-pink rose quartz rough chunk, rounded " +
    "massive habit with a gentle translucency and one polished face catching the light.",
  "clear-quartz":
    "Clear Quartz: a water-clear transparent quartz point cluster, glassy " +
    "hexagonal terminated prisms with bright internal reflections and sharp facets.",
  "black-tourmaline":
    "Black Tourmaline: a jet-black schorl tourmaline specimen, striated " +
    "columnar prisms with triangular cross-section and glassy lustre.",
  citrine:
    "Citrine: a golden honey-yellow citrine point cluster, translucent " +
    "hexagonal terminated crystals glowing warm amber in the light.",
  "tigers-eye":
    "Tiger's Eye: a polished golden-brown tiger's eye palm stone, smooth " +
    "oval cabochon with silky chatoyant bands of amber, bronze and dark brown.",
  "lapis-lazuli":
    "Lapis Lazuli: a deep royal-blue lapis lazuli rough chunk with tiny " +
    "golden pyrite flecks and faint white calcite veining.",
  moonstone:
    "Moonstone: a milky-white moonstone tumbled stone, smooth oval with " +
    "a soft floating blue-white adularescent sheen.",
  selenite:
    "Selenite: a pearly translucent-white selenite wand, a tapered " +
    "fibrous gypsum rod with silky satin-spar lustre.",
  hematite:
    "Hematite: a metallic gunmetal-grey hematite tumbled stone, smooth " +
    "oval with a mirror-bright silver lustre and subtle red-brown edge.",
  carnelian:
    "Carnelian: a glowing translucent orange-red carnelian tumbled stone, " +
    "smooth oval with warm banded sunset tones.",
  "green-aventurine":
    "Green Aventurine: a soft leaf-green aventurine tumbled stone, smooth " +
    "oval with a gentle sparkle of mica glints.",
  // Herbs — fresh sprig or small bundle, true to the plant.
  sage:
    "Garden Sage: a fresh sprig of grey-green pebbly-textured oval sage " +
    "leaves on a short woody stem, soft matte surface.",
  lavender:
    "Lavender: a fresh sprig of lavender, slender green stem with narrow " +
    "silvery leaves and a dense spike of small violet-purple buds.",
  chamomile:
    "Chamomile: a fresh chamomile sprig with feathery green leaves and two " +
    "small daisy flowers, white petals around a domed golden-yellow centre.",
  rosemary:
    "Rosemary: a fresh rosemary sprig, stiff woody stem lined with narrow " +
    "dark-green needle leaves, resinous and upright.",
  mint:
    "Mint: a fresh mint sprig, bright-green serrated oval leaves in " +
    "opposite pairs on a square green stem, crisp and dewy.",
  mugwort:
    "Mugwort: a fresh mugwort sprig, deeply lobed dark-green leaves with " +
    "silvery-white downy undersides on a tall stem.",
  "lemon-balm":
    "Lemon Balm: a fresh lemon balm sprig, heart-shaped wrinkled " +
    "lime-green leaves with scalloped edges on a square stem.",
  rose:
    "Rose: a fresh pink garden rose bloom with one bud and two serrated " +
    "dark-green leaves, soft layered petals with a light dew sheen.",
};

export function buildPrompt(id) {
  const subject = REMEDY_PROMPTS[id];
  if (!subject) throw new Error(`Unknown remedy id: ${id}`);
  return `${STYLE_TEMPLATE} Subject: ${subject}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withJitter = (ms) => ms + Math.random() * 2000;

function parseRetryAfter(err) {
  const msg = String(err?.message ?? err);
  const m = msg.match(/retry[-\s]?after[:\s]+(\d+)/i);
  if (m) return Number(m[1]) * 1000;
  const details = err?.details ?? err?.cause?.details;
  if (Array.isArray(details)) {
    const info = details.find((d) => d?.retryDelay);
    const s = info?.retryDelay?.match?.(/(\d+)s/);
    if (s) return Number(s[1]) * 1000;
  }
  return null;
}

function statusOf(err) {
  const msg = String(err?.message ?? err);
  const code = err?.code ?? err?.cause?.code ?? "";
  const blob = `${code} ${msg}`;
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(blob)) return 429;
  const m = blob.match(/\b(5\d\d)\b/);
  return m ? Number(m[1]) : 0;
}

function finishedPasses(id) {
  try {
    execFileSync(
      "python3",
      [join(HERE, "verify-remedy-images.py"), "--check", id],
      { stdio: "ignore" },
    );
    return true;
  } catch {
    return false;
  }
}

async function generateOne(model, id) {
  const result = await model.generateContent(buildPrompt(id));
  const parts = result.response.inlineDataParts() ?? [];
  const image = parts.find((p) => p.inlineData?.mimeType.startsWith("image/"));
  if (!image?.inlineData) throw new Error("Model returned no image part.");
  return {
    mimeType: image.inlineData.mimeType,
    data: Buffer.from(image.inlineData.data, "base64"),
  };
}

async function main() {
  const args = process.argv.slice(2);
  let only = null;
  let rawDir = RAW_DIR;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--only" && args[i + 1]) only = args[++i].split(",");
    else if (args[i] === "--raw-dir" && args[i + 1]) rawDir = args[++i];
  }
  mkdirSync(rawDir, { recursive: true });

  const cfgPath = join(ROOT, "quota-firebase-config.json");
  const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
  const configured =
    typeof cfg.apiKey === "string" &&
    cfg.apiKey.length > 0 &&
    typeof cfg.projectId === "string" &&
    cfg.projectId.length > 0;
  console.log(
    `[remedies] quota config present: ${configured} (projectId set: ${typeof cfg.projectId === "string" && cfg.projectId.length > 0})`,
  );
  if (!configured) throw new Error("Quota config missing apiKey/projectId.");

  const app = initializeApp(cfg, "quota-batch");
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  const model = getGenerativeModel(ai, {
    model: IMAGE_MODEL,
    generationConfig: { responseModalities: [ResponseModality.IMAGE] },
  });

  const ids = Object.keys(REMEDY_PROMPTS).filter((id) => !only || only.includes(id));
  if (only) {
    const unknown = only.filter((id) => !REMEDY_PROMPTS[id]);
    if (unknown.length) throw new Error(`Unknown remedy id(s): ${unknown.join(", ")}`);
  }

  const report = { generated: [], skipped: [], failed: [] };
  let consecutive429 = 0;
  for (const id of ids) {
    if (finishedPasses(id)) {
      console.log(`[remedies] ${id}: finished PNG passes — skipping.`);
      report.skipped.push(id);
      continue;
    }
    let attempt = 0;
    let backoffMs = 30_000;
    for (;;) {
      try {
        if (attempt > 0 || report.generated.length + report.failed.length > 0) {
          await sleep(withJitter(4000));
        }
        const img = await generateOne(model, id);
        const ext = img.mimeType.includes("jpeg") ? "jpg" : img.mimeType.split("/")[1] ?? "png";
        const out = join(rawDir, `${id}.${ext === "jpeg" ? "jpg" : ext}`);
        writeFileSync(out, img.data);
        console.log(`[remedies] ${id}: saved ${out} (${img.mimeType}, ${img.data.length} bytes).`);
        report.generated.push(id);
        consecutive429 = 0;
        break;
      } catch (err) {
        const status = statusOf(err);
        console.error(`[remedies] ${id}: attempt ${attempt + 1} failed (${status || "non-retryable"}): ${String(err?.message ?? err).slice(0, 200)}`);
        if (status === 429) consecutive429 += 1;
        else if (status < 500 || status > 599) {
          report.failed.push(`${id}: ${String(err?.message ?? err).slice(0, 120)}`);
          consecutive429 = 0;
          break;
        } else {
          consecutive429 = 0;
        }
        if (consecutive429 >= 3) {
          console.error("[remedies] 3 consecutive 429s — hard 15-minute cooldown.");
          await sleep(15 * 60_000);
          consecutive429 = 0;
          backoffMs = 30_000;
        } else {
          const wait = parseRetryAfter(err) ?? backoffMs;
          console.error(`[remedies] backing off ${(wait / 1000).toFixed(0)}s...`);
          await sleep(wait);
          backoffMs = Math.min(backoffMs * 2, 8 * 60_000);
        }
        attempt += 1;
        if (attempt >= 6) {
          report.failed.push(`${id}: gave up after 6 attempts`);
          break;
        }
      }
    }
  }
  console.log(`[remedies] done. generated=${report.generated.length} skipped=${report.skipped.length} failed=${report.failed.length}`);
  if (report.failed.length) console.error(`[remedies] failures: ${report.failed.join(" | ")}`);
  if (report.failed.length && !report.generated.length && !report.skipped.length) process.exitCode = 1;
}

await main();
