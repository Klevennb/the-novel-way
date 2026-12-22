import { citedIds, countWords } from "../manuscript/content";
import type { Citation } from "../citations/content";
import { reconcileAnchor, type BookNote } from "../notes";
import {
  bookCitations,
  orderedChapters,
  reportingDate,
  withCitations,
  type WritingBook,
  type WritingChapter,
  type WritingPorts,
} from "./writing-book";
import { savedWritingBookSchema } from "./writing-validation";

const equal = (left: unknown, right: unknown) =>
  JSON.stringify(left) === JSON.stringify(right);

/**
 * The chapter's notes as the restore point kept them, followed by notes
 * added since. Later notes are never discarded: they stay, reconciled
 * against the recovered text, and detach when their passage is gone.
 */
function recoveredNotes(
  book: WritingBook,
  source: WritingBook,
  earlier: WritingChapter,
): BookNote[] {
  const kept = new Map(
    source.notes
      .filter((note) => note.chapterId === earlier.id)
      .map((note) => [note.id, note]),
  );
  if (
    book.notes.some(
      (note) => kept.has(note.id) && note.chapterId !== earlier.id,
    )
  )
    throw new Error("A recovered note identity is in use by another chapter.");
  const notes = book.notes.map((note) => {
    if (note.chapterId !== earlier.id) return note;
    const restored = kept.get(note.id);
    kept.delete(note.id);
    return restored ?? reconcileAnchor(note, earlier.document);
  });
  return [...notes, ...kept.values()];
}

/**
 * The book's citations followed by any the recovered text cites that were
 * deleted since the restore point, so no reference comes back unresolved.
 * Citations still in the book keep their current details.
 */
function recoveredCitations(
  book: WritingBook,
  source: WritingBook,
  earlier: WritingChapter,
): Citation[] {
  const current = bookCitations(book);
  const cited = citedIds(earlier.document);
  const returning = bookCitations(source).filter(
    (citation) =>
      cited.has(citation.id) &&
      !current.some((item) => item.id === citation.id),
  );
  return [...current, ...returning];
}

/** Place a returning chapter at its earlier position and act, if still possible. */
function insertChapter(
  book: WritingBook,
  source: WritingBook,
  earlier: WritingChapter,
): Pick<WritingBook, "chapter" | "remainingChapters" | "groups"> {
  const chapters = orderedChapters(book);
  const index = orderedChapters(source).findIndex(
    (chapter) => chapter.id === earlier.id,
  );
  chapters.splice(Math.min(index, chapters.length), 0, earlier);
  const groupId = source.groups.find((group) =>
    group.chapterIds.includes(earlier.id),
  )?.id;
  return {
    chapter: chapters[0] ?? null,
    remainingChapters: chapters.slice(1),
    groups: book.groups.map((group) =>
      group.id === groupId
        ? { ...group, chapterIds: [...group.chapterIds, earlier.id] }
        : group,
    ),
  };
}

/**
 * Bring one chapter back to its state in a restore point: its title,
 * details, text and notes. The change is recorded as a labeled recovery
 * adjustment on the current day, never as rewritten earlier activity.
 */
export function recoverChapter(
  book: WritingBook,
  source: WritingBook,
  chapterId: string,
  ports: WritingPorts,
): WritingBook {
  const earlier = orderedChapters(source).find(
    (chapter) => chapter.id === chapterId,
  );
  if (!earlier)
    throw new Error("This restore point does not contain that chapter.");
  if (book.trash.some((item) => item.chapter.id === chapterId))
    throw new Error(
      "This chapter is in the trash. Restore it from the trash first, then recover its earlier text.",
    );
  const current = orderedChapters(book).find(
    (chapter) => chapter.id === chapterId,
  );
  const notes = recoveredNotes(book, source, earlier);
  if (current && equal(current, earlier) && equal(notes, book.notes))
    throw new Error("This chapter already matches the restore point.");
  const occurredAt = ports.now();
  const structure = current
    ? {
        chapter:
          book.chapter?.id === chapterId
            ? structuredClone(earlier)
            : book.chapter,
        remainingChapters: book.remainingChapters.map((chapter) =>
          chapter.id === chapterId ? structuredClone(earlier) : chapter,
        ),
        groups: book.groups,
      }
    : insertChapter(book, source, structuredClone(earlier));
  const next: WritingBook = withCitations(
    {
      ...book,
      ...structure,
      notes,
      activity: [
        ...book.activity,
        {
          id: ports.id(),
          chapterId,
          chapterTitle: earlier.title,
          kind: "chapter-recovered",
          occurredAt,
          date: reportingDate(occurredAt, book.reportingTimeZone),
          before: current ? countWords(current.document) : 0,
          after: countWords(earlier.document),
          countVersion: 1,
        },
      ],
    },
    recoveredCitations(book, source, earlier),
  );
  const parsed = savedWritingBookSchema.safeParse({ revision: 0, book: next });
  if (!parsed.success)
    throw new Error(
      "This chapter cannot be recovered consistently with the current book. Nothing was changed.",
    );
  return parsed.data.book;
}
