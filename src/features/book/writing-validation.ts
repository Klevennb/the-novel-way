import { z } from "zod";
import { documentSchema, countWords } from "../manuscript/content";
import {
  reportingDate,
  orderedChapters,
  type SavedWritingBook,
} from "./writing-book";
import { chapterNotesSchema } from "../notes";
import { writingGoalSchema } from "./onboarding";

const id = z.string().min(1);
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
function validTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
const instant = z.iso.datetime();
const chapterSchema = z.strictObject({
  id,
  title: z.string(),
  document: documentSchema,
});
const bookFields = {
  countVersion: z.literal(1),
  id,
  title: z.string(),
  createdAt: instant,
  reportingTimeZone: z.string().refine(validTimeZone),
  chapter: chapterSchema,
  activity: z.array(
    z.strictObject({
      id,
      chapterId: id,
      occurredAt: instant,
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      before: count,
      after: count,
      countVersion: z.literal(1),
    }),
  ),
};
const legacyBookSchema = z.strictObject({
  ...bookFields,
  schemaVersion: z.literal(1),
});
const notesBookSchema = z.strictObject({
  ...bookFields,
  schemaVersion: z.literal(2),
  notes: chapterNotesSchema,
});
const currentBookSchema = z.strictObject({
  ...bookFields,
  schemaVersion: z.literal(3),
  notes: chapterNotesSchema,
  author: z.string(),
  remainingChapters: z.array(chapterSchema),
  groups: z.array(
    z.strictObject({ id, title: z.string(), chapterIds: z.array(id).min(1) }),
  ),
  goal: writingGoalSchema.nullable(),
});
export const savedWritingBookSchema: z.ZodType<SavedWritingBook> = z
  .strictObject({
    revision: count,
    book: z.union([legacyBookSchema, notesBookSchema, currentBookSchema]),
  })
  .transform(({ revision, book }) => ({
    revision,
    book:
      book.schemaVersion === 3
        ? book
        : {
            ...book,
            schemaVersion: 3 as const,
            notes: book.schemaVersion === 1 ? [] : book.notes,
            author: "",
            remainingChapters: [],
            groups: [],
            goal: null,
          },
  }))
  .superRefine(({ book }, context) => {
    const issue = (message: string) =>
      context.addIssue({ code: "custom", message });
    const chapters = orderedChapters(book);
    const chapterIds = new Set(chapters.map((chapter) => chapter.id));
    if (chapterIds.size !== chapters.length)
      issue("Duplicate chapter identity.");
    if (book.notes.some((note) => !chapterIds.has(note.chapterId)))
      issue("A note belongs to an unavailable chapter.");
    const grouped = book.groups.flatMap((group) => group.chapterIds);
    if (
      new Set(book.groups.map((group) => group.id)).size !==
        book.groups.length ||
      new Set(grouped).size !== grouped.length ||
      grouped.some((chapterId) => !chapterIds.has(chapterId))
    )
      issue("Invalid chapter groups.");
    if (!validTimeZone(book.reportingTimeZone)) return;
    const previous = new Map(chapters.map((chapter) => [chapter.id, 0]));
    const ids = new Set<string>();
    for (const operation of book.activity) {
      if (!instant.safeParse(operation.occurredAt).success) continue;
      if (
        ids.has(operation.id) ||
        !chapterIds.has(operation.chapterId) ||
        operation.before !== previous.get(operation.chapterId) ||
        operation.date !==
          reportingDate(operation.occurredAt, book.reportingTimeZone)
      )
        issue("Inconsistent writing activity.");
      ids.add(operation.id);
      previous.set(operation.chapterId, operation.after);
    }
    if (
      chapters.some(
        (chapter) => previous.get(chapter.id) !== countWords(chapter.document),
      )
    )
      issue("Activity does not match manuscript word count.");
  });

export function openWritingBook(raw: unknown) {
  if (raw === null) return { kind: "empty" as const };
  const parsed = savedWritingBookSchema.safeParse(raw);
  if (
    parsed.success &&
    orderedChapters(parsed.data.book).every((chapter) =>
      chapter.document.blocks.every(
        (block) =>
          block.kind === "paragraph" &&
          block.runs.every((run) => run.marks.length === 0),
      ),
    )
  )
    return { kind: "editable" as const, saved: parsed.data };
  return { kind: "recovery" as const, raw };
}
