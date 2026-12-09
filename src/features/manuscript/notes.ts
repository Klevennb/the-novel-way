import { z } from "zod";

const position = z.strictObject({
  blockId: z.string().min(1),
  offset: z.number().int().nonnegative(),
});
export const passageContextSchema = z.strictObject({
  before: z.string(),
  after: z.string(),
});
/**
 * A text range between stable block positions. The excerpt and context are
 * private recovery material refreshed as the passage changes; experiment
 * fixtures predate context, so the editor adapter accepts its absence.
 */
const range = z.strictObject({
  kind: z.literal("range"),
  from: position,
  to: position,
  excerpt: z.string(),
  context: passageContextSchema.optional(),
});
const picture = z.strictObject({
  kind: z.literal("picture"),
  blockId: z.string().min(1),
});
export const noteAnchorSchema = z.discriminatedUnion("kind", [
  range,
  picture,
  z.strictObject({ kind: z.literal("chapter") }),
  z.strictObject({
    kind: z.literal("detached"),
    previous: z.union([range, picture]),
    reason: z.literal("content-removed"),
  }),
]);
export type NoteAnchor = z.infer<typeof noteAnchorSchema>;
export type RangeAnchor = z.infer<typeof range>;
export type PictureAnchor = z.infer<typeof picture>;
export type PassageContext = z.infer<typeof passageContextSchema>;

const uniqueIds = (notes: { id: string }[]) =>
  new Set(notes.map((note) => note.id)).size === notes.length;

/** Anchors tracked by the editor adapter, independent of note text. */
export const trackedAnchorsSchema = z
  .array(z.strictObject({ id: z.string().min(1), anchor: noteAnchorSchema }))
  .refine(uniqueIds, "Note IDs must be unique");
export type TrackedAnchor = z.infer<typeof trackedAnchorsSchema>[number];

export const notesSchema = z
  .array(
    z.strictObject({
      id: z.string().min(1),
      body: z.string(),
      anchor: noteAnchorSchema,
    }),
  )
  .refine(uniqueIds, "Note IDs must be unique");
export type Note = z.infer<typeof notesSchema>[number];
export interface Position {
  blockId: string;
  offset: number;
}
