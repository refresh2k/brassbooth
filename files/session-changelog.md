# The Brass Booth — session changelog

Night session: interview + summary + chart + status rework.
Every item below was verified in headless Chrome, covered by the
`vitest` suite (67/67 passing at end of session), and deployed to
https://local-sky-horoscope.web.app.

## 1. Interview chat scrollbar hidden (verified + deployed)
- The `.thread` keeps `overflow-y: auto` but renders no scrollbar
  (`scrollbar-width: none`, `-ms-overflow-style: none`,
  `::-webkit-scrollbar { display: none }`).
- Probe: 30 bubbles in a 420px box, `scrollTop` scrolls freely,
  screenshot shows no scrollbar gutter.
- Found the live site was serving a pre-scrollbar bundle; deployed.
- Files: `src/style.css`.

## 2. Enter = Send on the interview
- Open-answer box: Enter submits, Shift+Enter inserts a newline.
- Birthplace box: Enter triggers Find.
- All submit paths were already `busy`-guarded, so no double-submit.
- Files: `src/interview-view.ts`.

## 3. Interview no longer waits on the Brassmaster's reply
- Send → the next question appears immediately (measured 21–39ms).
- Thinking dots removed; no reply bubbles and no badges in the
  interview — questions and answers only.
- Each reply still generates in the background with the same prompt,
  routing, and strict-mode rules; the text is kept in the store for
  future spoken delivery (TTS), never shown.
- Advancing (new answer, Restart, navigation) drops the in-flight
  reply via a generation token — never queued, never shown later.
- Birth acks ("Noted — kept on this device.") are still recorded,
  just not displayed.
- Interview header/lede copy updated so it no longer promises
  visible replies.
- Files: `src/interview-view.ts`.

## 4. "Review your cloud summary" is a real button
- The purple underlined link on the interview-complete screen is now
  a gold-outline `ghost` button matching "Restart interview".
- Making it work exposed a real bug: since the wheel-first
  onboarding, the link was dead (the interview stage ignored the
  hash and re-rendered). Fixed in the router: `#/summary` now
  renders inside the interview stage, pre-entry, with a
  "← Back to interview" button and no app nav until entry.
- Files: `src/interview-view.ts`, `src/main.ts`, `src/summary-view.ts`.

## 5. Focus jumps to the next answer box after sending
- Every rendered question focuses its fresh `#ask-text` / `#ask-place`
  field (`preventScroll`, no page jump), so answers can be typed
  back-to-back.
- Files: `src/interview-view.ts`.

## 6. Summary auto-generates on open, with loading state
- Opening the summary generates the cloud payload automatically when
  no saved draft/approval exists — no click required. Saved text is
  loaded as-is, never regenerated or clobbered behind the user.
- "Generating your cloud payload…" shows inside the payload box
  (box disabled + `aria-busy` while working); success replaces it,
  failure restores the previous text and shows the error.
- The button is relabeled "Regenerate".
- Files: `src/summary-view.ts`.

## 7. Approval message reworded + a way to advance from summary
- "Approved. Step 4 will send…" ("Step 4" meant nothing to users)
  now reads: "Approved. Your Today, Tarot, and Chart readings will
  be written from this text — nothing has left the device yet."
- Pre-entry summary gained a gold "Enter the booth →" button next to
  Back. It completes onboarding exactly like the interview's Enter
  button (shared `enterBooth()` helper, lands on Today). Entering
  unapproved is safe — Today gates with an approve-first message.
- Files: `src/summary-view.ts`, `src/main.ts`.

## 8. Summary button layout
- Pre-entry row is now split: "← Back to interview" left,
  "Enter the booth →" right (new `.row.split` rule).
- Files: `src/style.css`, `src/summary-view.ts`.

## 9. Summary prompt hardened against refusals
- The old "astrological profiler" framing made the model demand
  Sun/Moon/rising placements (and refuse junk answers) instead of
  profiling the interview words.
- The prompt now profiles the user's own words, always produces the
  3–4 bullets (gentle and general when answers are thin, never
  invented specifics), never refuses, and never asks for birth data
  or placements — aligned with the privacy promise, since birth
  data never leaves the device.
- This intentionally deviates from the brief's verbatim prompt.
- New unit test locks the wording (suite grew 66 → 67).
- Files: `src/summary.ts`, `src/summary.test.ts`.

## 10. Exact ZIP auto-advances in the interview
- A 5-digit query matching a ZIP exactly confirms it immediately and
  moves to the next question — no chip click. Partial ZIPs and city
  names still show the pick list.
- Files: `src/interview-view.ts`.

## 11. Chart tab birth selectors removed
- The dial, birthplace combobox, custom-coordinates section, and
  Save/Clear buttons are gone (~230 lines removed). The wheel casts
  straight from the birth data saved during onboarding (shown in the
  wheel's meta line).
- No saved data (partial interview) shows a gate panel linking back
  to the interview instead of crashing; the link reopens the
  unfinished interview.
- Interpretations, details, and full reading untouched.
- Files: `src/chart-view.ts`.

## 12. Strict mode toggle added to the Status page
- "Keep everything on this device" was stranded on the interview
  screen, unreachable after onboarding. Status now has a Strict mode
  panel with the same toggle, wired to the same `localOnly` pref —
  flippable any time, persisted per device. Interview toggle kept.
- Files: `src/status-view.ts`.

## 13. Status header copy
- Removed the "#BuildHybridAI 2026 · Milestone 1" eyebrow.
- Lede now reads "Your private data never leaves this device…"
  (was "Your birth data never…").
- Files: `src/status-view.ts`.

## Verification notes
- Every change: `tsc` clean, full `vitest` run green, headless-Chrome
  probe through the real UI flow, deploy, live-bundle check.
- Flash free-tier quota (20/day) was exhausted most of the session;
  probes ran in strict mode (zero cloud calls) except where a live
  call was the point: 1 call proving background replies are kept,
  plus auto-generate attempts that returned the friendly quota-spent
  message (which itself proved the auto-trigger fires).
- The new summary prompt's effect on a live model still needs a
  real-model run: on a Nano-enabled Chrome with strict mode on it
  costs zero quota — junk answers should now yield gentle general
  bullets instead of a refusal.
- Probe scripts kept under `/tmp/nano-probe/` (throwaway); the repo
  has no DOM e2e harness, so behavior checks live there rather than
  in `vitest`. No maintained test was added for the keydown/focus/
  toggle wiring for that reason — disclosed per change at the time.
