import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

function src(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");
}

const INTERVIEW_SRC = src("interview-view.ts");
const TAROT_SRC = src("tarot-view.ts");

/** Slice one block out of a source file for ordering checks. */
function block(
  source: string,
  startMarker: string,
  endMarker: string,
): string {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  return source.slice(start, end);
}

const TAROT_STEP = block(
  INTERVIEW_SRC,
  '} else if (step.kind === "tarot") {',
  "    } else {",
);

// The big-flip overlay helper, in each view, for parity checks.
const INTERVIEW_FOCUS = block(
  INTERVIEW_SRC,
  "function showCardFocus(card: Card): void {",
  "window.setTimeout(() => spread.classList.remove(\"dealing\"), 900);",
);
const PAGE_FOCUS = block(
  TAROT_SRC,
  "function showCardFocus(card: Card): void {",
  "function deal(drawn: Card[]): void {",
);

/** Normalize a function body so indentation can't hide a difference. */
function slim(fn: string): string {
  return fn
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n");
}

describe("interview first reveal opens the big-card overlay", () => {
  it("shows the overlay on reveal", () => {
    expect(TAROT_STEP).toContain("showCardFocus(card)");
    // Reveal first, then the overlay — the small card sits under it.
    const addAt = TAROT_STEP.indexOf("revealed.add(i)");
    const focusAt = TAROT_STEP.lastIndexOf("showCardFocus(card)");
    expect(addAt).toBeGreaterThan(-1);
    expect(focusAt).toBeGreaterThan(addAt);
  });

  it("runs the exact same overlay as the tarot page", () => {
    // Same helper, same presentation, same timing — reused, not reinvented.
    expect(slim(INTERVIEW_FOCUS)).toBe(slim(PAGE_FOCUS));
  });

  it("appends the overlay to the interview root so it covers the screen", () => {
    expect(TAROT_STEP).toContain("root.append(overlay)");
  });

  it("shows the big card image plus the name caption", () => {
    expect(TAROT_STEP).toContain('overlay.className = "card-focus"');
    expect(TAROT_STEP).toContain("img.src = resolveArt(card, deck)");
    expect(TAROT_STEP).toContain("caption.textContent = card.name");
  });
});

describe("interview overlay dismissal", () => {
  it("lifts on its own after 2600 ms", () => {
    expect(TAROT_STEP).toContain(
      "window.setTimeout(() => overlay.remove(), 2600)",
    );
  });

  it("dismisses on tap", () => {
    expect(TAROT_STEP).toContain(
      'overlay.addEventListener("click", () => overlay.remove())',
    );
  });

  it("replaces a stale overlay instead of stacking", () => {
    expect(TAROT_STEP).toContain('root.querySelector(".card-focus")?.remove()');
  });
});

describe("interview re-tap enlarges without re-flipping", () => {
  it("opens the overlay again on an already-revealed card", () => {
    // Two focus call sites: the re-tap early return and the first reveal.
    expect(TAROT_STEP.match(/showCardFocus\(card\)/g)).toHaveLength(2);
    const guardAt = TAROT_STEP.indexOf("if (revealed.has(i))");
    const firstFocusAt = TAROT_STEP.indexOf("showCardFocus(card)");
    expect(guardAt).toBeGreaterThan(-1);
    expect(firstFocusAt).toBeGreaterThan(guardAt);
  });

  it("never re-fires reveal logic on a re-tap", () => {
    const retap = block(TAROT_STEP, "if (revealed.has(i))", "revealed.add(i)");
    expect(retap).toContain("showCardFocus(card)");
    expect(retap).toContain("return;");
    expect(retap).not.toContain("revealed.add");
    expect(retap).not.toContain("classList.add");
    expect(retap).not.toContain("meaning.classList.remove");
  });

  it("keeps the flip button enabled after reveal", () => {
    // A disabled button takes the re-tap path with it.
    expect(INTERVIEW_SRC).not.toContain("flip.disabled");
  });

  it("labels a revealed card as enlargeable, like the tarot page", () => {
    expect(TAROT_STEP).toContain(
      "`Enlarge ${SPREAD_POSITIONS[i]} card: ${card.name}`",
    );
  });
});

describe("interview tarot step keeps the rest of the flow", () => {
  it("still shows the one-line meaning under the card on reveal", () => {
    expect(TAROT_STEP).toContain('meaning.className = "card-meaning hidden"');
    expect(TAROT_STEP).toContain('meaning.textContent = tarotMeaning(card)');
    const addAt = TAROT_STEP.indexOf("revealed.add(i)");
    const meaningAt = TAROT_STEP.indexOf('meaning.classList.remove("hidden")');
    expect(meaningAt).toBeGreaterThan(addAt);
  });

  it("keeps Continue gated on all three revealed", () => {
    expect(TAROT_STEP).toContain(
      "if (revealed.size === drawn.length) cont.classList.remove(\"hidden\")",
    );
    // The gate runs on the reveal path only — re-taps return early.
    const gateAt = TAROT_STEP.indexOf("revealed.size === drawn.length");
    const addAt = TAROT_STEP.indexOf("revealed.add(i)");
    expect(gateAt).toBeGreaterThan(addAt);
  });

  it("leaves the dealing animation alone", () => {
    expect(TAROT_STEP).toContain('<div class="spread dealing" id="ask-spread">');
    expect(TAROT_STEP).toContain(
      "window.setTimeout(() => spread.classList.remove(\"dealing\"), 900)",
    );
  });

  it("leaves the Continue → submitTarot flow alone", () => {
    expect(TAROT_STEP).toContain("void submitTarot(drawn)");
  });
});
