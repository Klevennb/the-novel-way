import { z } from "zod";

const position = z.strictObject({
  blockId: z.string().min(1),
  offset: z.number().int().nonnegative(),
});
const range = z.strictObject({
  kind: z.literal("range"),
  from: position,
  to: position,
  excerpt: z.string(),
});
const picture = z.strictObject({
  kind: z.literal("picture"),
  blockId: z.string().min(1),
});
export const notesSchema = z
  .array(
    z.strictObject({
      id: z.string().min(1),
      body: z.string(),
      anchor: z.discriminatedUnion("kind", [
        range,
        picture,
        z.strictObject({ kind: z.literal("chapter") }),
        z.strictObject({
          kind: z.literal("detached"),
          previous: z.union([range, picture]),
          reason: z.literal("content-removed"),
        }),
      ]),
    }),
  )
  .refine(
    (notes) => new Set(notes.map((note) => note.id)).size === notes.length,
    "Note IDs must be unique",
  );
export type Note = z.infer<typeof notesSchema>[number];
export interface Position {
  blockId: string;
  offset: number;
}
