import { z } from "zod";
import type { ManuscriptDocument } from "./document";

const id = z.string().min(1);
const runs = z.array(
  z.strictObject({
    text: z.string().min(1),
    marks: z
      .array(z.enum(["bold", "italic"]))
      .refine((marks) => new Set(marks).size === marks.length),
  }),
);
const block = z.discriminatedUnion("kind", [
  z.strictObject({ id, kind: z.literal("paragraph"), runs }),
  z.strictObject({ id, kind: z.literal("quotation"), runs }),
  z.strictObject({
    id,
    kind: z.literal("heading"),
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    runs,
  }),
  z.strictObject({ id, kind: z.literal("scene-break") }),
  z.strictObject({
    id,
    kind: z.literal("picture"),
    assetId: id,
    caption: z.string(),
    alt: z.string(),
    decorative: z.boolean(),
    width: z.enum(["small", "medium", "full"]),
  }),
  z.strictObject({
    id,
    kind: z.literal("picture-placeholder"),
    description: z.string(),
  }),
]);
export const documentSchema: z.ZodType<ManuscriptDocument> = z
  .strictObject({
    version: z.literal(1),
    blocks: z.array(block),
  })
  .refine(
    (doc) =>
      new Set(doc.blocks.map((block) => block.id)).size === doc.blocks.length,
    "Block IDs must be unique",
  );
