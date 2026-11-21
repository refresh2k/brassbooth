/**
 * Interview step order (pure, tested). Tarot comes right after
 * birth-date entry: first when the wheel-stage moment already
 * exists, otherwise right after the birth-moment step.
 */

export type StepKind = "birth-moment" | "birth-place" | "tarot" | "open";

/** Sara's heading for the interview tarot step. */
export const TAROT_STEP_HEADING = "Pick your fate";

/** Static interview prompts, asked verbatim every run. */
export const BIRTH_MOMENT_PROMPT = "When exactly were you born?";
export const BIRTH_PLACE_PROMPT = "Where were you born?";

/** The six open-ended interview questions, in ask order. */
export const INTERVIEW_OPEN_QUESTIONS: string[] = [
  "What's been on your mind most lately?",
  "How are your closest relationships right now?",
  "How is work — or whatever fills your days — feeling?",
  "In a word or two, how would you describe your mood this week?",
  "Is there a decision you're circling around?",
  "What would you most want the next month to bring?",
];

export function interviewBirthSteps(hasMoment: boolean): StepKind[] {
  const steps: StepKind[] = hasMoment ? [] : ["birth-moment"];
  steps.push("tarot", "birth-place");
  return steps;
}
