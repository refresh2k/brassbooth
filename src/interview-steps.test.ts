import { describe, expect, it } from "vitest";
import { TAROT_STEP_HEADING, interviewBirthSteps } from "./interview-steps";

describe("interview birth-step order", () => {
  it("uses Sara's heading for the tarot step", () => {
    expect(TAROT_STEP_HEADING).toBe("Pick your fate");
  });

  it("puts tarot first when the wheel-stage moment exists", () => {
    expect(interviewBirthSteps(true)).toEqual(["tarot", "birth-place"]);
  });

  it("puts tarot right after birth-moment entry otherwise", () => {
    expect(interviewBirthSteps(false)).toEqual([
      "birth-moment",
      "tarot",
      "birth-place",
    ]);
  });
});
