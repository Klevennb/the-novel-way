import { z } from "zod";
import type { ManuscriptDocument, OmittedPictureSource } from "./document";

const id = z.string().min(1);
const runs = z.array(
  z.strictObject({
    text: z.string().min(1),
    marks: z
      .array(z.enum(["bold", "italic"]))
      .refine((marks) => new Set(marks).size === marks.length),
  }),
);
/** Longest kept original file name, matching stored picture metadata. */
const MAX_SOURCE_NAME = 255;
export const omittedPictureSourceSchema: z.ZodType<OmittedPictureSource> =
  z.strictObject({
    name: z.string().max(MAX_SOURCE_NAME),
    mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    size: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  });
const pictureFields = {
  id,
  kind: z.literal("picture"),
  caption: z.string(),
  alt: z.string(),
  decorative: z.boolean(),
  width: z.enum(["small", "medium", "full"]),
};
// A picture has exactly one source: a stored asset or an omitted file.
const picture = z.union([
  z.strictObject({ ...pictureFields, assetId: id }),
  z.strictObject({ ...pictureFields, omitted: omittedPictureSourceSchema }),
]);
const otherBlock = z.discriminatedUnion("kind", [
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
    kind: z.literal("picture-placeholder"),
    description: z.string(),
  }),
]);
const block = z.union([otherBlock, picture]);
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
