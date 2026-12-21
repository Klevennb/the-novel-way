import { z } from "zod";
import {
  createWritingBook,
  orderedChapters,
  type WritingBook,
  type WritingPorts,
} from "./writing-book";
import { startingTemplates } from "./starting-templates";

export const writingGoalSchema = z
  .strictObject({
    target: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    start: z.iso.date(),
    end: z.iso.date(),
  })
  .refine(
    (goal) => goal.end >= goal.start,
    "The end date must be on or after the start date.",
  );
export type WritingGoal = z.infer<typeof writingGoalSchema>;
export const bookMetadataSchema = z.strictObject({
  title: z.string().trim().min(1, "Enter a book title."),
  author: z.string().trim(),
});
export const startingBookSchema = bookMetadataSchema.extend({
  template: z.enum(["blank", "light", "three-act"]),
  goal: writingGoalSchema.nullable(),
});
export type StartingBookInput = z.infer<typeof startingBookSchema>;

/**
 * A newly started book has no writing history and only empty chapters, so
 * creating or switching to it can never present content as new writing.
 */
export function isNewWritingBook(book: WritingBook): boolean {
  return (
    !book.cover &&
    !book.citations &&
    !book.activity.length &&
    !book.trash.length &&
    !book.ideaBoard.cards.length &&
    !book.ideaBoard.cardTrash.length &&
    !book.mindMaps.maps.length &&
    !book.mindMaps.mapTrash.length &&
    orderedChapters(book).every((chapter) =>
      chapter.document.blocks.every(
        (block) => block.kind === "paragraph" && !block.runs.length,
      ),
    )
  );
}

export function createStartingBook(
  input: StartingBookInput,
  timeZone: string,
  ports: WritingPorts,
) {
  const values = startingBookSchema.parse(input);
  const book = {
    ...createWritingBook(timeZone, ports),
    title: values.title,
    author: values.author,
    goal: values.goal,
  };
  const template = startingTemplates.find(
    (item) => item.id === values.template,
  );
  if (!template || !template.prompts.length) return book;
  const chapters = template.prompts.map((_, index) =>
    index === 0
      ? book.chapter
      : {
          id: ports.id(),
          title: `Chapter ${index + 1}`,
          document: {
            version: 1 as const,
            blocks: [{ id: ports.id(), kind: "paragraph" as const, runs: [] }],
          },
        },
  );
  book.remainingChapters = chapters.slice(1);
  book.notes = chapters.map((chapter, index) => ({
    id: ports.id(),
    chapterId: chapter.id,
    title: "Starting guidance",
    body: template.prompts[index] ?? "",
    anchor: { kind: "chapter" },
  }));
  if (values.template === "three-act")
    book.groups = ["Act I", "Act II", "Act III"].map((title, index) => ({
      id: ports.id(),
      title,
      chapterIds: chapters
        .slice(index * 3, index * 3 + 3)
        .map((chapter) => chapter.id),
    }));
  return book;
}
