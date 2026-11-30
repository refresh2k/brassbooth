# The Brass Booth

A privacy-first AI horoscope booth, built for the **#BuildHybridAI 2026**
hackathon. Most horoscope apps upload your birth data to a server. The
Brass Booth runs the personal half on your device and sends only the
reading request to the cloud — there are no accounts, and your birth
data, interview answers, and diary never leave your hardware.

- **Live demo:** https://local-sky-horoscope.web.app
- **Demo video:** https://youtu.be/jFeEo-kSzas
- **License:** Apache-2.0 (see [LICENSE](LICENSE))

## What it does

Step up to the booth and the Brassmaster — a carnival barker with two
voices, Normal (kind, comical) and Roast (sharper elbows) — interviews
you on-device, then serves the readings from the menu:

- **Today** — your daily horoscope
- **Tarot** — three decks (1909 Rider-Waite-Smith, Brassworks, and the
  burlesque deck, which is the default), plus custom card backs
  generated on demand; readings can be played aloud with synced word
  highlighting
- **Runes** — a daily rune draw from the pouch (one per day)
- **Oracle** — three ways to ask: crystal ball, Ouija board, Stargate dial
- **Palm** — palm reading
- **Chart** — your full natal chart, computed on-device
- **Diary** — a private daily diary that never leaves the device
- **Calendar** — a timing calendar built from your transits
- **Cabinet** — remedies and crystals matched to your recent readings

An 18+ gate opens the booth. Readings are tied to a random per-device
ID; there is no sign-in because there is nothing to sign in to.

## How the hybrid AI works

The routing decision is the product: what runs where decides what
privacy actually means.

**On-device (Chrome's built-in local model, via Firebase AI Logic):**

- The intake interview and the local summary of your answers
- The ephemeris — the actual planet math — so the chart itself never
  needs a server round-trip

**In the cloud (Firebase AI Logic):**

- Gemini 3.5 Flash Lite for quick readings
- Gemini 4 Hydrogen for the deep readings (natal, tarot, timing)
- Gemini TTS for the spoken readings

**What never leaves the device:** birth date/time/place, raw interview
answers, diary entries.
**What goes to the cloud:** the reading request and the locally
computed summary it is based on.
**What comes back:** generated reading text. Firestore stores only
cloud-generated reading text, under strict security rules.

Where Chrome's built-in AI is unavailable, the app falls back to cloud
models and everything still works.

## For judges

No credentials needed — no accounts or sign-in. Open the live demo in
Chrome (desktop or Android), confirm the 18+ gate, enter a birth date,
time, and place (or use the sample), then run the on-device interview
or go straight to a reading. On-device features work where Chrome's
built-in AI is available (for example, recent Android phones);
elsewhere the cloud fallback covers every feature.

## Tech stack

- Vite + TypeScript single-page app, hosted on Firebase Hosting
- Firebase AI Logic for all model calls — on-device and cloud; there
  are no direct model calls anywhere in this codebase
- Firestore for cloud-generated reading text only
- Vitest: **790 tests passing** (`npm test`)

## Run it locally

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # vitest suite
npm run build    # tsc + production bundle into dist/
npm run deploy   # build + firebase deploy --only hosting
```

### Configuration

Two config sources, both gitignored:

1. **`.env`** — copy `.env.example` and fill in the `VITE_FIREBASE_*`
   values for the app's own Firebase project (hosting identity +
   Firestore). Without it, the page shows `Firebase · Awaiting
   project` and the on-device features still run.
2. **`quota-firebase-config.json`** (repo root) — the web config of
   the separate Firebase project that serves the cloud AI calls, so
   AI quota is isolated from the hosting project. `src/quota-app.ts`
   imports it at build time, so the file must exist to build. Keys:
   `apiKey`, `appId`, `authDomain`, `messagingSenderId`, `projectId`,
   `storageBucket`.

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

`public/assets/cards/` (full-res) and `public/assets/cards-720/` hold
the public-domain 1909 Rider-Waite-Smith scans (Pamela Colman Smith,
via the Steve P. restoration mirrored at `mixvlad/TarotCards`).
`public/assets/cards-dark/` (Brassworks) and `public/assets/cards-burl/`
(Burlesque) hold the custom Firefly decks. Each deck ships all 78
fronts plus its own `Back.jpg`, and the picker serves every deck
entirely from its own directory — no cross-deck fallback. One quirk
kept on purpose: the dark deck's Nine of Swords shows eight swords.

Tarot art credits:

- Rider-Waite deck: public domain — Pamela Colman Smith, 1909.
  Source: https://github.com/mixvlad/TarotCards
- Brassworks and burlesque decks: original AI-generated art
  (Adobe Firefly), created for this project.

## License

Apache-2.0. See [LICENSE](LICENSE).
