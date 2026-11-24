You are working in the Brass Booth web app repo (this directory). A desktop
layout layer shipped today in src/styles/desktop.css (commit c5f0c70): all
rules inside @media (min-width: 1024px), mobile below 1024px unchanged.
The owner reviewed it on his desktop (viewport 1534 x 847 CSS px) and
reports the cards are cut off. An inspection measured the problem exactly:

ORACLE PAGE (#/ouija), Brassmaster selected:
- The card is NOT cropped by its container. It renders about 270 x 488 px,
  fully inside its panel, but the panel starts around y=505 because of the
  header, intro, oracle-picker bar and Ask area above it, so the bottom
  ~196 px of the card, including the "BRASSMASTER" caption and the
  "VOICE ON" button, falls below the fold at load. Scrolled, it all fits.
- Goal: at 1534 x 847, and generally at desktop widths with viewport
  heights around 800-900 px, the complete Brassmaster card (caption
  included) and the voice toggle are visible in the first screen with no
  scrolling.

TAROT PAGE (#/tarot):
- Same class of problem reported with a drawn spread: the spread cards
  run below the fold / appear cut off at the same viewport.
- Goal: with a three-card spread drawn, all spread cards are fully
  visible in the first screen at 1534 x 847, captions included. If the
  cards need a size cap, cap by height so the row fits the screen.

RULES:
1. Presentation layer only: src/styles/desktop.css. Touch src/main.ts only
   if a new stylesheet import is truly required (prefer not).
2. Below 1024px nothing changes. The phone layout stays exactly as is.
3. Keep the design language: brass, witchy, gothic, steampunk; pill
   buttons; brass cards. This is a fit-and-composition fix, not a redesign.
4. The fix must be structural (grid rows, sizing caps, spacing), not a
   one-viewport hack: it should hold from 1024px wide up and from about
   700px to 1200px viewport heights.
5. Run npm test when done; everything must pass.
6. Leave changes UNCOMMITTED. Do not deploy, do not push.
7. Finish with a short report: what you changed and why it fixes the
   measured problem, plus the test result.
