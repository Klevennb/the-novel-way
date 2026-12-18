import { z } from "zod";

/** Rebuildable catalog metadata; never the authoritative manuscript. */
export const catalogSummarySchema = z.strictObject({
  revision: z.number().int().nonnegative(),
  bookId: z.string().min(1),
  title: z.string(),
  author: z.string(),
  words: z.number().int().nonnegative(),
  target: z.number().int().positive().nullable(),
  editedAt: z.iso.datetime().nullable(),
});
export type CatalogSummary = z.infer<typeof catalogSummarySchema>;
