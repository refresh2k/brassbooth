# Brassworks custom deck (Firefly art lands here)

Drop finished card fronts into this directory and register them in
`manifest.json`:

```json
{
  "major-0": "00-fool.png",
  "cups-1": "ace-of-cups.png"
}
```

Card ids: `major-0`…`major-21` in Fool→World order; minors as
`{wands|cups|swords|pentacles}-{1..14}` where 1–10 are pips and
11/12/13/14 are Page/Knight/Queen/King (see `src/deck.ts`).

Any card missing from the manifest automatically falls back to its
Rider-Waite placeholder, so the deck ships complete from day one and
improves card by card. The tarot screen shows the live N/78 count.
