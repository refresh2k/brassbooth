# Build Brief — Local Sky (working title)

**Privacy-first AI horoscope app for #BuildHybridAI 2026 (Firebase Hybrid AI Hackathon)**
**Submissions close Mon Nov 30, 2026, 2:00 PM PT. Solo entry. Must be free of charge.**

---

## 1. One-liner

A horoscope app that interviews you on your own device, summarizes what you said locally, and only then sends the summary — never your raw answers or birth data — to the cloud for a full daily horoscope, natal chart reading, and tarot. Your chart never leaves your device.

## 2. Why this wins

- **Privacy is the rationale, not a feature.** Astrology apps collect the most personal data there is: birth time/place, relationship status, fears, hopes. Every major app ships it all to a server. This one doesn't. That is the architectural justification the judges grade.
- **Both tiers earn their keep.** Nano does real work (interview + summary). Cloud does real work (long-form readings). Neither tier is a demo.
- **Real audience, real problem.** Horoscope/astrology apps have tens of millions of users. The privacy-first angle is a genuine differentiator.
- **Transparent state feedback.** Every AI answer carries a visible badge: `ON_DEVICE` or `IN_CLOUD` (from the SDK's `inferenceSource`). The user always knows where their words went.

## 3. Features — MVP scope

### Must-have (ship these)
1. **On-device intake interview.** Structured Q&A, app-driven: birth date, birth time, birth place, plus 5–8 open questions (what's on your mind, relationships, work, mood). Nano handles one turn at a time; the app keeps conversation state. Birth data is stored locally only.
2. **Local summary + user review (the privacy proof).** Nano condenses the interview into a short profile summary using a fixed prompt: "You are an astrological profiler. Summarize the user's emotional state, current life themes, and primary concerns into exactly 3–4 bullet points (under 120 words). Do NOT include dates, names, or locations." The screen is a side-by-side diff: left (shielded, stays local) shows what was scrubbed — exact birth time/place, raw diary answers, names; right (cloud payload) shows exactly what leaves the device. A scrubbing indicator states: "Zero identifying timestamps, locations, or raw diary inputs included in cloud payload." The user edits/approves before anything is sent.
3. **Daily horoscope.** Cloud Gemini 3 Flash generates a detailed daily reading from the approved summary + today's transits. One tap to regenerate. Saved to history.
4. **Natal chart (computed, not hallucinated).** Planet positions, Ascendant, aspects, and moon phase are computed on-device with `astronomy-engine`. Houses use the **Whole Sign** system (House 1 = Ascendant sign, each house = one whole sign) — `astronomy-engine` gives celestial coordinates but not Placidus/Koch house cusps, and Whole Sign is mathematically straightforward, clean to render, and respected in modern astrology. The positions are then fed to cloud Gemini 3 Flash (or Pro for the full reading) for interpretation. The LLM never computes ephemeris data. The wheel is an interactive SVG: tap a planet to highlight its aspect lines and pull up the cloud-written interpretation (`IN_CLOUD` badge).
5. **Tarot reading.** 3-card draw (past / present / future), seeded random from the 78-card deck. Cloud interpretation per card + overall. Card art: custom-generated, 79 images (78 cards + back) — James gens via Adobe Firefly (unlimited-generations offer, first year) with one style-reference image for consistency. Style LOCKED Nov 11 (hybrid): set 2's gold line-art border/frame + set 1's painterly scene interiors — dark navy/black, metallic gold, moody. Approved sample: the hybrid Fool (`files/tarot-style-reference-hybrid-fool.jpg`). Card back decision Nov 11: the FIRST back wins — the moon-phase celestial column (set 1), re-framed in the set-2 border for consistency; the mandala back (`files/tarot-style-reference-back-2.jpg`) is busier and muddier at card size. Final back: `files/tarot-card-back-final.jpg`. Placeholders until custom art lands: download the public-domain Rider-Waite 78-card pack into `/assets` now (https://github.com/mixvlad/TarotCards — full-res JPG/PNG + 720px, or its `download_commons_deck.py` script); the app ships with placeholders and swaps in custom Firefly art card by card as it's generated.
6. **Timing calendar.** Moon phases, retrogrades, and transits computed locally and shown as "good days for X" suggestions, saved as calendar events with attached readings. Past readings attach to their dates.
7. **Daily diary.** One short entry per day (free text + mood tag), stored locally only — never leaves the device. Nano reads it on-device and folds themes, mood, and ongoing concerns into the profile summary (#2); the summary feeds the daily horoscope (#3), so today's reading can reference what you wrote yesterday without the raw text ever leaving the phone. Entries appear on the calendar next to their day's reading. Privacy line: "your diary never leaves your device."

### Nice-to-have (only if time)
7. **Synastry / compatibility.** Second person's birth data (also local-only), cloud compatibility reading.
8. **Voice reading.** Gemini TTS reads the daily horoscope aloud (needs a quota account).
9. **iOS build.** Apple Foundation Models on-device path. Emulator-only testing.

### Out of scope
- Accounts/social features. No friend feeds, no sharing.
- Video generation (Veo is unsupported by Firebase AI Logic).
- Fine-tuned or embedding models (unsupported by Firebase AI Logic).

## 4. Hybrid routing table

| Feature | Tier | Model | Mode | Why here |
|---|---|---|---|---|
| Interview Q&A | On-device | Gemini Nano | `PREFER_ON_DEVICE` | Raw personal answers never leave the phone |
| Profile summary | On-device | Gemini Nano | `PREFER_ON_DEVICE` | Short text job, Nano's sweet spot; user reviews it |
| Daily horoscope | Cloud | Gemini 3 Flash | `ONLY_IN_CLOUD` | Long-form generation, needs the big model |
| Natal chart interpretation | Cloud | Gemini 3 Flash (Pro for full reading) | `ONLY_IN_CLOUD` | Long-form, multi-section reasoning |
| Tarot interpretation | Cloud | Gemini 3 Flash | `ONLY_IN_CLOUD` | Long-form, nuanced writing |
| Daily diary themes/mood | On-device | Gemini Nano | `PREFER_ON_DEVICE` | Diary text never leaves the phone; only themes/mood enter the profile summary |
| Tarot card art | Local assets | Custom Firefly-generated deck (79 images) | n/a | Pre-generated; instant + offline, PD pack is fallback |
| Offline quick reflection (toggle ON) | On-device | Gemini Nano | `ONLY_ON_DEVICE` | 2-sentence local reflection, proves true offline mode |
| Chart math (positions, houses, moon phase, retrogrades) | On-device, no AI | `astronomy-engine` library | n/a | Deterministic math; LLMs hallucinate ephemeris data |
| Timing suggestions | On-device, no AI | local transit computation | n/a | Same reason — computed, not generated |

**Fallback behavior:** on devices without Nano (e.g. older phones), `PREFER_ON_DEVICE` falls back to cloud and the UI says so plainly (`IN_CLOUD (FALLBACK)` badge, intake flow never breaks). On web, Chrome's on-device model can be finicky — it needs the right flags (`chrome://flags/#optimization-guide-on-device-model`) and a component download; check `window.ai` availability at startup and show a downloading/unavailable state instead of failing. The app never silently moves private text to the cloud: the summary screen always shows what is about to leave the device. A "Keep everything on this device" toggle switches interview/summary to `ONLY_ON_DEVICE` — and when ON, Nano generates a 2-sentence quick local reflection entirely offline, so the toggle is a real feature and the app is a true offline-capable PWA, not an API wrapper that dies without Wi-Fi.

## 5. Data flow

```
Birth data + interview answers + daily diary entries
  → stored LOCALLY ONLY (IndexedDB on web, local storage on Android)
  → Nano (on-device) condenses into a ~150-word profile summary
  → user reviews / edits the summary on-screen
  → approved summary + today's computed transits
  → cloud Gemini 3 Flash → daily horoscope / chart reading / tarot reading
  → reading saved locally, attached to calendar date
```

**What never leaves the device:** birth date/time/place, raw interview answers, diary entries, full natal chart data. Diary entries are read by Nano on-device only — raw text never enters the cloud payload.
**What goes to the cloud:** the user-approved summary + computed planet positions for the day.
**What comes back:** generated reading text (and optionally card art / TTS audio).

## 6. Screens

1. **Onboarding / interview** — chat-style, one question at a time, `ON_DEVICE` badge on every Nano reply.
2. **Your summary** — the local summary with edit box + "Approve & send" button. Shows exactly what leaves the device.
3. **Today** — daily horoscope, moon phase, one-line transit note. Regenerate button. `IN_CLOUD` badge.
4. **Chart** — natal wheel (computed positions), tap a planet/house for its cloud-written interpretation.
5. **Tarot** — draw 3 cards, reveal animation, per-card + overall reading.
6. **Calendar** — month view, good-days highlights, tap a date for its saved reading.
7. **Diary** — daily entry composer (free text + mood tag) and past entries; tap a date on the calendar to see that day's entry beside its reading.

## 7. Design system — the app matches the deck

The whole app wears the deck's art direction. If a screen doesn't look like it belongs next to the cards, it's wrong.

- **Palette (only these):** background near-black navy `#0A0E1A`; panels `#121829`; metallic gold `#C9A227` (borders, accents, headings); light gold `#E6C87A` (secondary accents); body text warm off-white `#E8E4D8`; muted text `#8A8FA3`. No other colors anywhere.
- **Type:** Cinzel for display/headings/card titles (matches the engraved caps on the cards); Inter for body and UI text. Both free on Google Fonts.
- **Cards and panels:** 1px gold hairline borders, 12px radius, dark faces. Hero surfaces (Today card, tarot draw) get ornate gold corner flourishes echoing the tarot border.
- **Background:** near-black with a very faint starfield/constellation line pattern (CSS/SVG, low opacity). No stock photos — the deck art is the only imagery.
- **Badges:** `ON_DEVICE` = gold outline pill; `IN_CLOUD` = solid gold pill with dark text; `IN_CLOUD (FALLBACK)` = dashed gold outline.
- **Buttons:** primary = gold fill, dark text; secondary = gold outline, gold text.
- **Calendar:** moon-phase icons, gold highlight for good days.
- **Natal wheel:** gold line-art SVG on dark, same visual language as the deck's line work.
- **Summary diff screen:** shielded side dark with a lock mark in gold; cloud payload side in the gold-outlined panel.

## 8. Tech stack

- **App:** Web first (PWA-style, works in Chrome desktop + mobile web). Android via the same web codebase wrapped or a Kotlin build sharing the Firebase layer; Sara's S25 for on-device Android testing (limited).
- **AI:** Firebase AI Logic SDK — hybrid inference (`firebase-ai-ondevice` on Android; JS SDK hybrid on web via Chrome Prompt API). Cloud models: `gemini-3-flash` (default), `gemini-3-pro` (full chart reading), `gemini-3-pro-image` / Nano Banana (card art, stretch).
- **Backend:** Firebase — Firestore (readings + calendar, user-scoped), App Check required (debug tokens accepted for dev), Firebase Hosting / App Hosting for the hosted URL.
- **Ephemeris:** `astronomy-engine` (npm) — planet positions, moon phase, rise/set; runs fully client-side.
- **Repo:** public GitHub repo with an open-source license. README states Firebase AI Logic is called at runtime, not just named.

## 9. Demo script (≤3 min video)

0:00–0:30 — The hook. "Most horoscope apps send your birth coordinates and deepest secrets to remote servers. Local Sky keeps your chart and diary trapped on your hardware."
0:30–1:15 — Intake + Nano summary. Show the side-by-side diff: what stays vs. what leaves. Zero AI payload leaves the device during intake.
1:15–2:00 — The cloud handoff. Send the approved summary; cloud returns the deep reading. Point at the latency and the `ON_DEVICE` vs `IN_CLOUD` badges.
2:00–2:30 — Interactive chart (ephemeris math on-device → cloud interpretation) + quick tarot flip.
2:30–3:00 — Airplane mode ON. Local features still work; Nano gives the 2-sentence offline reflection. "Private by architecture, not by promise."

## 10. Submission checklist (from the rules)

- [ ] Working demo app, hosted URL (Firebase Hosting/App Hosting)
- [ ] Public repo (GitHub/GitLab) with open-source license
- [ ] Firebase AI Logic called at runtime (on-device + cloud paths both live)
- [ ] Text description: how Firebase AI Logic was used, features, value prop
- [ ] Demo video ≤3 min, public on YouTube, English/subtitled
- [ ] App Check enabled
- [ ] README.md leads with the data-flow diagram + a 1-paragraph "Why Hybrid AI? (Hardware & Cost Justification)" section: on-device = instant latency, zero token cost for intake turns, total privacy for raw PII; cloud = complex multi-factor synthesis across planetary transits and houses that exceeds a small on-device model's reasoning.
- [ ] Free of charge, no paywall
- [ ] Multiple submissions allowed if substantially different (n/a — one entry)

## 11. Build order + timeline

**Blocked:** Sat Nov 14 – Sun Nov 15 is the NASA Space Apps submission weekend (+ Carencro market scout Sat morning). **Real build window is Mon Nov 16 – Mon Nov 30 (~2 weeks).** Nov 12 has the annual review + the Firebase build session 1 PM ET (optional).

1. **Nov 11–12:** Firebase project, AI Logic SDK, App Check, repo + hosting scaffold. Download the PD Rider-Waite placeholder deck into `/assets` so tarot works end-to-end before custom art lands. (Before the weekend.)
2. **Nov 16–17:** Ephemeris + chart computation on-device; natal wheel UI.
3. **Nov 17–19:** On-device interview + local summary + review screen + daily diary (reuses the summary flow). Test Nano on desktop Chrome; verify once on Sara's S25.
4. **Nov 19–21:** Cloud reading generation (daily horoscope, chart interpretation, tarot). Firestore save + history.
5. **Nov 21–24:** Calendar + timing suggestions. Polish, badges, offline states.
6. **Nov 24–27:** Tarot art (Nano Banana, if quota account landed) or lock pre-rendered art. Demo video.
7. **Nov 28–30:** Buffer, final test on web + S25, submit by Mon Nov 30, 2:00 PM PT.

**Quota sprints:** only needed if TTS voice readings are wanted — tarot art no longer needs quota (public-domain assets). Sprint 1 deadline was Wed Nov 11, 4:00 PM CT (skipped). Sprint 2 request by Wed Nov 18, 10:00 AM PT; Sprint 3 (final) by Wed Nov 25, 10:00 AM PT. Accounts valid 4 days, one per entrant per project per sprint.

## 12. Risks & constraints

- **Nano is single-turn, ~4k tokens/request, ~256 output tokens.** The interview must be app-driven structured Q&A, not open chat. The summary must be short.
- **Device support:** Nano runs on Pixel 9/10, Galaxy S25/S26, OnePlus 13-class devices — and desktop Chrome. James's S23 does NOT run Nano (falls back to cloud). Emulators do NOT have Nano. Sara's S25 is the Android on-device test device (limited availability).
- **iOS:** Apple Foundation Models path exists but no iPhone to test on — emulator-only if time; web + Android is the graded entry.
- **Ephemeris accuracy:** verify `astronomy-engine` output against a known chart before trusting it in the demo.
- **Prize split still contradictory** ($10k grand + $3k/platform vs $30k grand; $30k total only solid). No bonus challenges listed as of Nov 11. Official Rules page still pending — morning watch cron still running.
- **Chrome on-device availability:** desktop Chrome Nano needs flags + a component download; test early on the actual build machine and make the fallback badge bulletproof.
- **No mock rule:** this is a real app, not a demo with faked hard parts. If a path can't be built for real, cut it rather than faking it.
