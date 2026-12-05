import { z } from "zod";
import type { OnboardingDraft } from "../../features/book";
const key = "the-novel-way-onboarding-v1";
const schema = z.strictObject({
  title: z.string(),
  author: z.string(),
  template: z.enum(["blank", "light", "three-act"]),
  enabled: z.boolean(),
  target: z.string(),
  start: z.string(),
  end: z.string(),
});
export function loadOnboardingDraft(): OnboardingDraft | undefined {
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
export function saveOnboardingDraft(draft: OnboardingDraft): void {
  sessionStorage.setItem(key, JSON.stringify(schema.parse(draft)));
}
export function clearOnboardingDraft(): void {
  try {
    sessionStorage.removeItem(key);
  } catch (error) {
    console.warn(
      "Could not clear onboarding draft",
      error instanceof Error ? error.name : "Unknown error",
    );
  }
}
