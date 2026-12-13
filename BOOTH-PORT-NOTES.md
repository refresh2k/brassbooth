# Brass Booth — Port to redwhiteblue.net/booth

**Live:** https://redwhiteblue.net/booth
**Date:** Dec 4, 2026
**Source:** `~/horoscope` on the build box (git HEAD `e9f2574`) — copied, never modified.
**Working copy:** `~/booth-port` on the build box. All edits happened there.
**Deploy target:** IONOS webspace `redwhiteblue/booth/` (dirs 755, files 644 after upload).

The original Booth (Firebase-hosted, in #BuildHybridAI judging Dec 10–16) was only
ever read from. See "Original untouched" at the bottom.

## What was copied

The full Booth app (Vite + TypeScript): tarot flow and decks, rune pouch, horoscope
wheel and chart, interview, ouija, palm, crystals, calendar, diary, today, summary,
settings. Adapted to plain Apache/PHP shared hosting under the `/booth/` path:

- `vite.config.ts` sets `base: "/booth/"`; hardcoded absolute asset paths (deck
  artwork dirs, Brassmaster stills/GIF, crystal ball, palm art, rune pouch,
  remedy images, backdrop) were prefixed with `/booth`.
- No Node server, no Firebase Hosting assumptions; the built `dist/` is served
  as static files plus one PHP shim.

## What was rewired

**All model traffic goes to the Jetson, through a same-origin PHP shim:**

- New `src/model-backend.ts`: `jetsonChat()` POSTs `{messages, max_tokens,
  temperature}` to `booth-proxy.php` in the booth folder. Any failure throws
  `ModelUnavailableError` — "The Booth's model is asleep right now." — and the
  views serve the app's honest fallback. Never a fake reading, never an error wall.
- `booth-proxy.php` (adapted from the almanac's ask-proxy) reads its config
  server-side from `booth/data/model-config.php` and calls the Jetson with the
  secret `X-Site-Key` header. The booth has its OWN config copy in its OWN
  web-denied `data/` dir (`.htaccess` deny-all; verified HTTP 403 from the
  public internet). The config was copied server-side on IONOS from the
  church's live `kjc/data/model-config.php`; the key never appears in client
  code, this repo, or any log.
- Path: browser → `booth-proxy.php` → Tailscale Funnel
  (`https://refresh-jetson.tailc705d8.ts.net`) → Jetson guard proxy →
  llama-server, model `gemma-4-e2b-q4_k_s.gguf`.
- `src/cloud.ts` now routes through `jetsonChat` (leak scan, retry structure,
  and friendly error mapping kept). `src/nano-chat.ts` was rewritten without
  Firebase: the on-device path uses the browser Prompt API directly where
  available and otherwise falls back to the Jetson; inference-source labels
  ("on_device" / "in_cloud") are unchanged.
- **Timeouts adapted to a local model's real latency:** measured full tarot
  readings take ~55–85 s (Jetson at 25 W, ~26 tok/s solo). Client generation
  cap raised 45 s → 180 s; shim curl timeout 200 s. One 502 was observed in an
  early seeded test when the entry warmup and a manual draw collided at the
  old 120 s caps; after the margin raise, no run produced a ≥400 response.
- **Reading history:** Firestore replaced with localStorage
  (`local-sky-readings-v1`, newest-first, cap 200) behind the exact same
  exported API in `src/readings.ts`.

## What was disabled (removed cleanly, no dead buttons)

- **Text-to-speech / read-aloud:** `tts.ts`, `tts-control.ts`, `tts-cache.ts`,
  `speech-highlight.ts`, `prompt-clips.ts` deleted; all TTS control mounts,
  speech-highlight rendering, stage speech-pollers, and TTS prewarm calls
  removed from tarot, today, ouija, palm, and interview views.
- **Image generation (custom card backs):** `card-back.ts` and `quota-app.ts`
  (the second Firebase app) deleted; the settings card-back section removed.
  Cards always show the deck's own `Back.jpg` — standard deck backs remain.
- **Interview spoken quips + Brassmaster GIF drop:** removed wholesale. Quips
  are still generated and saved as text turns (they feed the summary); only
  the spoken delivery and the drop animation are gone.
- **Firebase, entirely:** `firebase.ts` deleted; `.env`, `firebase.json`,
  `firestore.rules`, `firestore.indexes.json` deleted in the copy; AppCheck
  gone with the SDK.

Kept quirks, faithful to the original: burlesque deck is the default, readings
open with no Brassmaster welcome preamble, one rune pick per day (the pouch is
removed once the day's draw stands), interview cards carry through the day,
Roast/Normal personas untouched.

## Audit — no Firebase anywhere in the copy

- Built bundle (`dist/` JS/CSS/HTML): **zero matches** for
  `firebase|firestore|googleapis|generativelanguage|aiplatform|recaptcha`.
  (Four source files still contain the word "firebase" in comments or test
  names; nothing ships.)
- Live network surface in every verification run below: **zero**
  Firebase-family requests. The only model endpoint the app calls is
  `booth-proxy.php`.
- Unit tests in the copy: 562 passed / 33 failed. Every failure traces to a
  sanctioned change above (tests asserting removed TTS/card-back/drop
  behavior; test-side URL→disk mapping vs. the `/booth` prefix; cloud
  labels/timeout). `cloud-clean.test.ts` was updated for the port and is
  24/24 green.

## Verification evidence (live, Dec 4, 2026)

Headless Chrome on the build box driving https://redwhiteblue.net/booth,
plus shell-level shim tests:

- **First-visit flow:** fresh profile renders the entry wheel ("THE BRASS
  BOOTH — When were you born?…"), 108 requests, 0 console errors, 0 bad
  responses. (An early run also caught remedy images resolving to the wrong
  root; fixed by the `/booth` prefix in `remedy-art.ts` and redeployed.)
- **Tarot reading end-to-end — REAL MODEL (in_cloud):** three distinct
  readings generated by `gemma-4-e2b-q4_k_s.gguf` through the shim: a manual
  draw ("The past tells us you were navigating life with a wonderfully calm
  temperament…"), a redraw ("The past looks like a very calm little river,
  friend…"), and a third reading that restored from storage on a later
  browser launch ("The past shows you were a true juggler, a little whirlwind
  of brilliant energy…"). Direct shim tests: HTTP 200 with the real model id;
  two concurrent shim calls both returned 200 (55 s / 82 s).
- **Rune pick lands and locks:** pouch click drew **Isa · Tiger's Eye**
  ("Ice — stillness; wait, do not force."), the pouch was removed from the
  page (the one-a-day lock), and after a fresh browser launch the same draw
  still stands with no pouch (localStorage `brass-booth-rune-draw`,
  dateISO 2026-12-04, America/Chicago).
- **Horoscope wheel:** renders from the seeded birth record; chart meta reads
  "Minot, North Dakota · 1982-06-15 12:00 (UTC-5)".
- Screenshots from the runs are in `/tmp/booth-verify/` on the build box
  (ephemeral): fresh-wheel, final-tarot, final-runes, resume-chart, and more.

Known limits: a reading takes about a minute to a minute and a half — that is
the Jetson E2B's real speed, and the app's waiting veil covers it. The entry
warmup pre-generates the day's readings in the background exactly as the
original designed; a scripted check that races the warmup sees the draw
button first, which is a test artifact, not a product behavior.

## Original untouched

`git -C ~/horoscope status --porcelain` after all work is byte-identical to
the snapshot taken before the port began (`/tmp/booth-orig-gitstatus-before.txt`
on the build box); HEAD is still `e9f2574`. The original deployment was not
modified in any way.

## Slappy critic fixes (Dec 4, 2026, late) — port only, original untouched

- Entry lede barker framing removed ("Step right up" is gone from visitor copy; the no-barker prompt guardrails stay). Entry now reads "One question at a time. Birth facts stay on this device."
- The "Oracle" tab is labelled what it is: **Ouija** (nav, mobile dock, and the view H1; route #/oracle and internal ids unchanged). The tab remains a 3-way picker (Ouija board / Crystal ball / Brassmaster).
- First-visit landing now shows a "What the Booth offers" panel (Tarot, Today, Chart, Runes, Ouija, Palm, Cabinet, Diary, Calendar + the plain model/privacy line) before the interview; the interview flow itself is unchanged.
- Day dial: the ring was already calendar-correct (daysIn in stargate.ts) — it showed 1-30 only because the preset month was June. With the preset cleared (next item), the empty home month is January and the dial offers the full 1-31 (verified live in the DOM).
- The 06/15/1990 12:00 preset is cleared: the dial starts unset (--/--/---- --:--), getValue() returns null until the visitor sets it, and Confirm/Save with an unset dial asks for the date and saves nothing. Guard tests added in stargate.test.ts. 1990-06-15 remains only as sample data in test fixtures.
- Roast explained beside the voice toggle: "Roast: the Brassmaster teases you while he reads — funny, a little mean, but the reading still lands. Normal is the kind version."
- Deck setting explained under the picker: "The deck choice is only the artwork — every deck has the same 78 cards, and the readings come out the same."
- Setup copy rewritten plain ("How readings work"): readings are written by the Booth own model, reached through this site; nothing to download; no account; birth data stays on the device. The Chrome-flags / Gemini Nano download instructions are gone (0 hits in the shipped bundle).
- Completed readings (Today, Tarot, Ouija) now carry the plain line "That is your reading, written for you from your chart just now. It is kept on this device only." (adapted per view), and the shell renders a suite footer — "Part of the RedWhiteBlue.net suite" + home link — on the nav shell and the wheel/interview stages.
- Tests: 567 passed / 30 failed — the identical 9 pre-existing failing files as the pre-change baseline (565/30); no new failures. Build clean. Deployed rsync without --delete; booth-proxy.php and data/ preserved; config still 403; perms re-applied.
- Flagged, not fixed: ON_DEVICE / IN_CLOUD inference badges remain on reading views; Settings reset copy still mentions a "custom card back" (feature removed in the port — stale copy); repo README still describes the Firebase original (not served).

## Suite footer removed — James's ruling (Dec 5, 2026)

James's direct order (Dec 5, ~03:56 CT): take the "part of the red white blue dot net" suite furniture off all the sub-site pages — "there's no need for any of that." Each app stands on its own.

- Removed: `<footer class="suite-footer">Part of the <a href="https://redwhiteblue.net/">RedWhiteBlue.net</a> suite</footer>` from all three shell templates in `src/main.ts` (the nav shell and the wheel/interview stages), and the `.suite-footer` rule from `src/style.css`. The footer had been added by the Dec 4 critic-fix pass; the shell had no footer before it, so none remains.
- Kept: everything else from the fix pass — the plain "How readings work" setup copy, the completed-reading explanation lines, the Ouija relabel, the cleared birthday preset.
- Rebuilt (`npm run build`, tsc + vite clean) and rsynced to the webspace without `--delete` (booth-proxy.php + data/ preserved; `GET /booth/data/model-config.php` still 403); perms 755/644 re-applied. New bundle: index-CI1Y1yuL.js / index-BH4trlWh.css.
- Tests: vitest 567 passed / 30 failed, 9 failing files — identical to the pre-change baseline; no new failures.
- Verified live: /booth/ 200; served HTML, JS bundle, and CSS grep for "Part of RedWhiteBlue", suite-membership phrasing, and the bare word "suite" — zero hits; the Booth's own reading lines still present in the bundle.
- The frozen Firebase original was not touched (this is the port only, as always).
- STANDING: no suite branding on the sub-sites. Do not re-add a suite footer or home link to this app.

## Full chart reading truncation — fixed (Dec 5, 2026)

James pasted a full reading that stopped mid-sentence ("While your outer
self might be serious") — what he copied was the entire stored reading.
(Two other suspected defects in the same paste did not exist: the chart was
speed-run sample data, not his record, and the head was never clipped — a
copy/paste dropped the "Y" of "Your".)

**Root cause (measured, not inferred).** The full-reading call
(`runFull` → `cloudGeneratePro` → `jetsonChat`) passed no token budget, so
it ran on the shared 1024-token default. The base Gemma 4 E2B reasons
before it writes, and the reasoning shares that budget. Reproduced
through the live shim with the port's exact `buildFullInput` prompt:

- At 1024 tokens: `finish_reason: "length"`, 1024/1024 completion tokens
  used, ~3,400 chars of `reasoning_content` (~850 tokens) left only 715
  chars of prose, ending mid-sentence ("Your ambition isn't"). A direct
  Jetson call the same hour was worse: reasoning ate the entire budget
  and `content` came back empty.
- At 3072 tokens: `finish_reason: "stop"`, 1,567 completion tokens total,
  3,867 chars of prose, natural ending, 60 s generation.

Nothing downstream checked completeness: `generate()` never looked at
`finish_reason`, so the truncated text was saved by `saveReading` and
re-served by `loadFullReading` forever as the finished reading.

**Fix (port only; tarot/rune calls keep the 1024 default).**

- `chart-view.ts`: `FULL_READING_MAX_TOKENS = 3072`, passed by `runFull`
  through `cloudGeneratePro`. The constant carries the measurement above.
- `cloud.ts`: `CloudOptions.maxTokens` threaded through `generate()` to
  `jetsonChat`; `CloudReading.finishReason` surfaced from the reply.
  In `cloudGeneratePro` a reply with `finish_reason: "length"` now counts
  as a failed attempt — the standard attempt runs, and if it is also cut
  off, an error surfaces ("That reading ran long and was cut off before
  it finished — nothing was saved. Give it another try." via
  `friendlyCloudError`) instead of a truncated reading being stored.
- `model-backend.ts`: `JetsonReply.finishReason` parsed from the reply.
- Tests: 3 new cases in `cloud-clean.test.ts` (cut-off Pro falls back,
  both-attempts-cut-off rejects, budget is passed to the fetch). Suite:
  570 passed / 30 failed — the identical 9 pre-existing failing files as
  the baseline; no new failures. Build clean; new bundle
  `index-Y_KSsz2e.js`, deployed rsync without `--delete`
  (booth-proxy.php + data/ preserved, config still 403, perms 755/644).

**Verified live** (headless Chrome, fresh profile, seeded sample record
1982-06-15 12:00 Minot ND): the chart view's own requests showed
interp @1024 and **FULL @3072**; the reading landed behind the existing
"Writing your chart reading…" veil (~70–120 s under warmup contention)
and, after a graceful browser close and relaunch, restored from storage
at **3,926 chars, displayed identical to saved**, generate button gone.
Opening: "Your core drives are all about being the smartest person in the
room, and you absolutely want the spotlight on. With your Sun and Mercury
sitting together in Gemini in the tenth house, your energy is…" Ending:
"…Trust your instincts, lean into your communication skills, and remember
that the deepest transformations are waiting for you when you allow your
feelings to become tools for growth. Go out there and be the brilliant,
balanced, and emotionally profound person you are meant to be."

Verification footnote: the Dec 4 seed shape (`lat`/`lon`/`time`) does not
match `BirthData` (`latitude`/`longitude`/`timeHHMM`); with the old shape
`computeChart` gets undefined coordinates and `cast()` throws before
`loadFullReading` — no auto-generation, and the "Write full chart
reading" button has no click handler by design (generation is the
auto-flow's job). Real onboarding writes the correct shape; this only
ever affected test seeding.
