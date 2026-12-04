import { z } from "zod";
import { documentSchema, countWords } from "../manuscript/content";
import { reportingDate, type SavedWritingBook } from "./writing-book";
import { chapterNotesSchema } from "../notes";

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
const timeZone = z.string().refine(validTimeZone);
const instant = z.iso.datetime();
const activitySchema = z.strictObject({
  id,
  chapterId: id,
  occurredAt: instant,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  before: count,
  after: count,
  countVersion: z.literal(1),
});
const bookFields = {
  countVersion: z.literal(1),
  id,
  title: z.string(),
  createdAt: instant,
  reportingTimeZone: timeZone,
  chapter: z.strictObject({
    id,
    title: z.string(),
    document: documentSchema,
  }),
  activity: z.array(activitySchema),
};
const legacyBookSchema = z.strictObject({
  ...bookFields,
  schemaVersion: z.literal(1),
});
const currentBookSchema = z.strictObject({
  ...bookFields,
  schemaVersion: z.literal(2),
  notes: chapterNotesSchema,
});
export const savedWritingBookSchema: z.ZodType<SavedWritingBook> = z
  .strictObject({
    revision: count,
    book: z.union([legacyBookSchema, currentBookSchema]),
  })
  .superRefine(({ book }, context) => {
    if (
      book.schemaVersion === 2 &&
      book.notes.some((note) => note.chapterId !== book.chapter.id)
    )
      context.addIssue({
        code: "custom",
        message: "A note belongs to an unavailable chapter.",
      });
    if (!validTimeZone(book.reportingTimeZone)) return;
    let previous = 0;
    const ids = new Set<string>();
    for (const operation of book.activity) {
      // Zod format issues do not stop object refinements. Never format a date
      // until its boundary validation succeeds; malformed records need recovery.
      if (!instant.safeParse(operation.occurredAt).success) continue;
      if (
        ids.has(operation.id) ||
        operation.chapterId !== book.chapter.id ||
        operation.before !== previous ||
        operation.date !==
          reportingDate(operation.occurredAt, book.reportingTimeZone)
      ) {
        context.addIssue({
          code: "custom",
          message: "Inconsistent writing activity.",
        });
      }
      ids.add(operation.id);
      previous = operation.after;
    }
    if (previous !== countWords(book.chapter.document))
      context.addIssue({
        code: "custom",
        message: "Activity does not match manuscript word count.",
      });
  })
  .transform(({ revision, book }) => ({
    revision,
    book:
      book.schemaVersion === 1
        ? { ...book, schemaVersion: 2 as const, notes: [] }
        : book,
  }));

export function openWritingBook(raw: unknown) {
  if (raw === null) return { kind: "empty" as const };
  const parsed = savedWritingBookSchema.safeParse(raw);
  if (
    parsed.success &&
    parsed.data.book.chapter.document.blocks.every(
      (block) =>
        block.kind === "paragraph" &&
        block.runs.every((run) => run.marks.length === 0),
    )
  )
    return { kind: "editable" as const, saved: parsed.data };
  return { kind: "recovery" as const, raw };
}
