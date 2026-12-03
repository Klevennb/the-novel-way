import { z } from "zod";
import type { Head } from "../../features/book";
import type { Dataset } from "./book-database";

const id = z.string().min(1);
const revision = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const headSchema: z.ZodType<Head> = z.strictObject({
  datasetId: id,
  revision,
});
export const activePointerSchema = z.strictObject({
  id: z.literal("active"),
  datasetId: id,
});
export const datasetSchema: z.ZodType<Dataset> = z
  .strictObject({
    id,
    bookId: id,
    title: z.string(),
    revision,
    status: z.enum(["active", "staged", "retained"]),
    basedOn: headSchema.optional(),
  })
  .refine(
    (dataset) => dataset.status !== "staged" || dataset.basedOn !== undefined,
    "A staged dataset needs its source revision.",
  );
