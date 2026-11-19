/**
 * Milestone 1 AI Logic smoke test: exactly one test call through the
 * Firebase AI Logic SDK to the cloud Flash model. No direct API calls.
 */

import { getGenerativeModel, InferenceMode } from "firebase/ai";
import { getFirebase } from "./firebase";

export const CLOUD_TEST_MODEL = "gemini-3.5-flash-lite";

const TEST_PROMPT =
  "Reply with exactly this sentence and nothing else: " +
  "'The Brass Booth cloud link is live.'";

export interface CloudTestResult {
  text: string;
  inferenceSource: string;
  model: string;
}

/**
 * Run the single cloud test call. Resolves with the model's verbatim
 * reply plus the inference source reported by the SDK.
 */
export async function runCloudTestCall(): Promise<CloudTestResult> {
  const { ai } = getFirebase();
  // No birth data, interview answers, or diary entries are ever sent —
  // this fixed prompt carries no user data at all.
  const model = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: CLOUD_TEST_MODEL },
  });

  const result = await model.generateContent(TEST_PROMPT);
  return {
    text: result.response.text().trim(),
    inferenceSource: result.response.inferenceSource ?? "unknown",
    model: CLOUD_TEST_MODEL,
  };
}
