import { z } from "zod";

export const writingPreferencesSchema = z.strictObject({
  font: z.enum(["serif", "sans", "mono"]),
  size: z.number().min(12).max(36),
  lineHeight: z.number().min(1).max(3),
  margin: z.number().min(0).max(64),
  indentation: z.number().min(0).max(4),
  paragraphSpacing: z.number().min(0).max(3),
});
export type WritingPreferences = z.infer<typeof writingPreferencesSchema>;
export const defaultWritingPreferences: WritingPreferences = {
  font: "serif",
  size: 18,
  lineHeight: 1.7,
  margin: 16,
  indentation: 0,
  paragraphSpacing: 1,
};
