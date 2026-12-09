import { z } from "zod";
import type { OnboardingDraft } from "../../features/book";
const ONBOARDING_KEY = "the-novel-way-onboarding-v1";
/** Setup for a book that will replace the active one, kept separately. */
export const REPLACEMENT_DRAFT_KEY = "the-novel-way-replacement-v1";
const schema = z.strictObject({
  title: z.string(),
  author: z.string(),
  template: z.enum(["blank", "light", "three-act"]),
  enabled: z.boolean(),
  target: z.string(),
  start: z.string(),
  end: z.string(),
});
export function loadOnboardingDraft(
  key = ONBOARDING_KEY,
): OnboardingDraft | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch (error) {
    console.warn(
      "Onboarding draft unavailable",
      error instanceof Error ? error.name : "Unknown error",
    );
    return undefined;
  }
}
export function saveOnboardingDraft(
  draft: OnboardingDraft,
  key = ONBOARDING_KEY,
): void {
  sessionStorage.setItem(key, JSON.stringify(schema.parse(draft)));
}
export function clearOnboardingDraft(key = ONBOARDING_KEY): void {
  try {
    sessionStorage.removeItem(key);
  } catch (error) {
    console.warn(
      "Could not clear onboarding draft",
      error instanceof Error ? error.name : "Unknown error",
    );
  }
}
