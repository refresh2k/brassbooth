# Brass Booth — Crystal & herb images: generated, transparent, on both pages (Nov 22, 2026)

## Goal
Every crystal and herb in the app gets a real picture: generated once with the quota image model, finished as a TRANSPARENT-background PNG, and shown in both places these remedies appear — the Crystals & Herbs page, and the Rune Pouch result when that crystal is drawn as the day's companion. Deploy when done.

## Context (James, Nov 22, 09:58-09:59 CT)
- James, verbatim: "we have fucking image generation credits on that account right there. We should do a run of crystal and herb images to add them to both to the crystal and herb page and the rune page when they're selected." Follow-up, verbatim: "They should have transparent backgrounds too."
- The set is small and fixed: `src/data/crystals-herbs.ts` REMEDIES = 12 crystals + 8 herbs = 20 images, keyed by remedy id.
- The generation path already exists and is phone-proven (the custom card back): `getQuotaAI()` in `src/quota-app.ts`, image model `gemini-nano-banana-2.1` (`src/card-back.ts`). Generation runs through that quota path — and the Sprint 2 window closes Mon Nov 23 midnight PT, so this batch goes today.
- Today the Crystals & Herbs page is text-only (two dropdown groups with accordion detail, from this morning's run), and the Rune result shows the companion crystal as text only (`renderDraw` in `src/runes-view.ts`: glyph, "Rune · Crystal" name, meaning, "Carry X: ..." line).

## Steps
1. Safety snapshot first: commit the current tree before changing anything. (Earlier runs today landed commits after 735387f — whatever HEAD is when you start is the baseline; do not revert any of it.)
2. Batch-generate the 20 images with a script under `scripts/`, through the repo's quota image path (read config from the repo's quota files; NEVER print key values):
   - One shared style template for every prompt so the set reads as one family: a single specimen, centered, filling the frame, apothecary/grimoire specimen portrait — crystals as a handsome natural specimen or cluster true to that crystal's real color and habit; herbs as a fresh sprig or small bundle true to the plant. Name the specific crystal/herb and its identifying features in each prompt.
   - RATE LIMITED with the same account-protection rules as today's other batches: minimum 4 seconds between calls plus jitter, honor Retry-After, exponential backoff from 30s on 429/5xx, hard 15-minute cooldown after 3 consecutive 429s, resumable (skip remedies whose finished PNG already passes step 3).
3. Transparent finish — the deliverable is a PNG with a real alpha channel: if the model output carries genuine alpha, use it; otherwise remove the background with a segmentation tool (set up `rembg` in a venv on the box, or an equivalent) — do not ship a faked transparency (no white/black box pretending). Verify EVERY image: alpha channel present, subject intact (no eaten edges — clear quartz and pale herbs are the risk cases), then composite each over BOTH a dark and a light background and screenshot the contact sheets; regenerate or re-cut any image with fringing, halos, or a damaged subject. Resize to a web-sane size (≤800px on the long edge) and save as `public/assets/remedies/<remedyId>.png`.
4. Wire the images in, by remedy id, with a graceful fallback (missing/failed image = the UI looks exactly as it does today, never a broken-image icon):
   - Crystals & Herbs page: each remedy's image appears with its entry (the accordion detail is the natural home; keep the two-group dropdown layout and behavior intact).
   - Rune Pouch: the draw result shows the companion crystal's image alongside the existing glyph, name, meaning, and carry line. The rune glyph itself does not change.
   - No other pages change in this run.
5. Tests: keep the whole suite green from the starting HEAD; add coverage for the image mapping + fallback where the suite's patterns allow. `tsc` clean, `npm run build` passes.
6. Headless verification (system Chrome) at 390px: screenshot the Crystals & Herbs page with a crystal and an herb detail open (images present, clean on the panel background), and the Rune page after a draw (companion crystal image present). Zero console errors.
7. Deploy hosting to `local-sky-horoscope.web.app` when done.
8. Report: what changed (files), images generated / re-cut / failed (with ids), the transparency method actually used, total asset size, test count, headless results, deploy URL + live bundle hash, and deferred items listed explicitly.

## Baseline
Whatever HEAD the horoscope repo is at when this run starts (the dropdown, wheel, mood, oracle-stage, and settings-gear runs land first). Standalone run in the horoscope repo.
