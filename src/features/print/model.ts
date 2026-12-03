import { z } from "zod";
import { documentSchema } from "../manuscript";

export const printBookSchema = z
  .strictObject({
    title: z.string(),
    chapters: z
      .array(
        z.strictObject({
          id: z.string().min(1),
          title: z.string(),
          document: documentSchema,
        }),
      )
      .min(1),
    assets: z.array(
      z.strictObject({
        id: z.string(),
        data: z.string().startsWith("data:image/png;base64,"),
        width: z.number().positive(),
        height: z.number().positive(),
      }),
    ),
    titlePage: z.boolean(),
    contents: z.boolean(),
  })
  .refine(
    (book) =>
      new Set(book.chapters.map((chapter) => chapter.id)).size ===
      book.chapters.length,
    "Chapter identities must be unique",
  );
export type PrintBook = z.infer<typeof printBookSchema>;
export interface ChapterPages {
  id: string;
  start: number;
  end: number;
}
export interface PrintArtifact {
  bytes: Uint8Array<ArrayBuffer>;
  totalPages: number;
  frontMatterPages: number;
  chapters: ChapterPages[];
  text: string;
  passes: number;
  elapsedMs: number;
  tagged: boolean;
  contentLinks: number;
}
