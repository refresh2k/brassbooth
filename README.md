# The Brass Booth

Privacy-first AI horoscope for the **#BuildHybridAI 2026** hackathon.
Your chart and diary stay trapped on your hardware — only a summary you
approve ever reaches the cloud. (Firebase project `local-sky-horoscope`;
the project and hosting URL keep their names.)

```
Birth data + interview answers + daily diary entries
  → stored LOCALLY ONLY (IndexedDB on web)
  → Gemini Nano (on-device, via Firebase AI Logic) condenses into a profile summary
  → user reviews / edits the summary on-screen
  → approved summary + today's computed transits
  → cloud Gemini 3 Flash (via Firebase AI Logic) → daily horoscope / chart reading / tarot
  → reading saved locally, attached to calendar date
```

**What never leaves the device:** birth date/time/place, raw interview
answers, diary entries, full natal chart data.
**What goes to the cloud:** the user-approved summary + computed planet positions.
**What comes back:** generated reading text.

## Why Hybrid AI? (Hardware & Cost Justification)

On-device inference (Gemini Nano) gives instant latency, zero token cost for
every intake turn, and total privacy for raw PII — birth coordinates, fears,
diary text never touch a network. The cloud (Gemini 3 Flash) handles what a
small on-device model cannot: complex multi-factor synthesis across planetary
transits, houses, and the approved profile into long-form readings. Each tier
does the work it is best at, and every AI answer carries an `ON_DEVICE` or
`IN_CLOUD` badge (from the SDK's `inferenceSource`) so the user always knows
where their words went.

## Status

> Onboarding overhaul done: wheel-first first-run (Stargate dial /
> native inputs), computed 18+ check with Disney redirect for minors,
> interview → 8-screen main app, Settings Reset, hamburger mobile nav.
> TTS shipped: readings play aloud and stop when you switch tabs.

All AI inference goes through the Firebase AI Logic SDK at runtime — there
are no direct model calls anywhere in this codebase. See
[`build-brief.md`](build-brief.md) for the full plan.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
```

## Link Firebase (required for the cloud test call)

1. Create a Firebase project (suggested id: `local-sky`) and register a Web app.
2. Enable **AI Logic**, **App Check**, **Firestore**, and **Hosting**.
   Accept App Check debug tokens while developing.
3. Copy `.env.example` to `.env` and fill in `VITE_FIREBASE_*`.
   Dev builds mint an App Check debug token automatically — register the
   printed token under App Check in the console.
4. `npm run build && npx firebase deploy --only hosting`

The Nano availability check works with no Firebase configuration; the page
shows `Firebase · Awaiting project` until `.env` is filled in.

## Offline gazetteer

The birthplace picker searches ~109,000 places entirely on-device —
37,478 US cities (SimpleMaps), 30,667 world cities (GeoNames,
population over 15k), and 40,979 US ZIP codes — in lazy-loaded chunks
(~1.8 MB compressed total). No geocoding network calls exist anywhere
in the birthplace path, so birthplaces never leave the device and the
picker works in airplane mode. Timezones ship per place; DST offsets
resolve on-device via Intl. Regenerate with
`node scripts/build-gazetteer.mjs`; see `src/geo-data/ATTRIBUTION.md`.

## Tarot decks

`public/assets/cards/` (full-res) and `public/assets/cards-720/` hold the
public-domain 1909 Rider-Waite-Smith scans (Pamela Colman Smith, via the
Steve P. restoration mirrored at `mixvlad/TarotCards`).
`public/assets/cards-dark/` (Brassworks) and `public/assets/cards-burl/`
(Burlesque) hold the custom Firefly decks. Each deck ships all 78 fronts
plus its own `Back.jpg`, and the picker serves every deck entirely from
its own directory — no cross-deck fallback.

Tarot art credits:
- Rider-Waite deck: public domain — Pamela Colman Smith, 1909.
  Source: https://github.com/mixvlad/TarotCards
- Brassworks and burlesque decks: original AI-generated art
  (Adobe Firefly), created for this project.

## License

Apache-2.0. See [LICENSE](LICENSE).
