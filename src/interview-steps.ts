/**
 * Interview step order (pure, tested). Tarot comes right after
 * birth-date entry: first when the wheel-stage moment already
 * exists, otherwise right after the birth-moment step.
 */

export type StepKind = "birth-moment" | "birth-place" | "tarot" | "open";

/** Sara's heading for the interview tarot step. */
export const TAROT_STEP_HEADING = "Pick your fate";

export function interviewBirthSteps(hasMoment: boolean): StepKind[] {
  const steps: StepKind[] = hasMoment ? [] : ["birth-moment"];
  steps.push("tarot", "birth-place");
  return steps;
}
