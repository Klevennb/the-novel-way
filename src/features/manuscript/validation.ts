import { z } from "zod";
import {
  documentMarkers,
  documentVersionFor,
  type ManuscriptDocument,
  type OmittedPictureSource,
} from "./document";

/** Longest footnote body, in UTF-16 code units. */
export const FOOTNOTE_BODY_LIMIT = 10000;
const id = z.string().min(1);
const textRun = z.strictObject({
  text: z.string().min(1),
  marks: z
    .array(z.enum(["bold", "italic"]))
    .refine((marks) => new Set(marks).size === marks.length),
});
const footnoteMarker = z.strictObject({
  kind: z.literal("footnote"),
  id,
  body: z
    .string()
    .max(FOOTNOTE_BODY_LIMIT)
    .refine((body) => body.trim().length > 0, "A footnote needs text.")
    .refine((body) => body === body.trim(), "Footnote text is not trimmed."),
});
/** Only the citation's identity is kept; its details live with the book. */
const citationReference = z.strictObject({
  kind: z.literal("citation"),
  id,
  citationId: id,
});
const runs = z.array(z.union([textRun, footnoteMarker, citationReference]));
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
    version: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    blocks: z.array(block),
  })
  .refine(
    (doc) =>
      new Set(doc.blocks.map((block) => block.id)).size === doc.blocks.length,
    "Block IDs must be unique",
  )
  .refine((doc) => {
    const ids = documentMarkers(doc).map((marker) => marker.id);
    return new Set(ids).size === ids.length;
  }, "Footnote and citation reference IDs must be unique")
  .refine(
    (doc) => doc.version === documentVersionFor(doc.blocks),
    "The document version must be the oldest that holds its markers",
  );
