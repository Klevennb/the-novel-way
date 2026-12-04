import { z } from "zod";

export const chapterNoteSchema = z.strictObject({
  id: z.string().min(1),
  chapterId: z.string().min(1),
  title: z.string(),
  body: z.string(),
  anchor: z.strictObject({ kind: z.literal("chapter") }),
});
export type ChapterNote = z.infer<typeof chapterNoteSchema>;
export const chapterNotesSchema = z
  .array(chapterNoteSchema)
  .refine(
    (notes) => new Set(notes.map((note) => note.id)).size === notes.length,
    "Note identities must be unique.",
  );

export function createChapterNote(id: string, chapterId: string): ChapterNote {
  return chapterNoteSchema.parse({
    id,
    chapterId,
    title: "",
    body: "",
    anchor: { kind: "chapter" },
  });
}
