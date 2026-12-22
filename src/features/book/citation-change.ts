import {
  applyCitationCommand,
  type Citation,
  type CitationCommand,
} from "../citations/content";
import { citedIds, type ManuscriptDocument } from "../manuscript/content";
import {
  bookCitations,
  orderedChapters,
  withCitations,
  type WritingBook,
  type WritingPorts,
} from "./writing-book";
import { savedWritingBookSchema } from "./writing-validation";

export interface BookCitationChange {
  book: WritingBook;
  changed: boolean;
  createdId?: string;
  removed?: { citation: Citation; index: number };
}

/**
 * Apply a citation command to the book. Only the collection changes:
 * manuscript, notes and activity are untouched, so word counts and daily
 * growth never move. The schema follows the collection (ADR 0037).
 */
export function changeCitations(
  book: WritingBook,
  command: CitationCommand,
  ports: WritingPorts,
): BookCitationChange {
  if (command.kind === "remove") refuseCitedRemoval(book, command.id);
  const result = applyCitationCommand(bookCitations(book), command, ports);
  if (!result.changed) return { book, changed: false };
  const next = withCitations(book, result.citations);
  if (!savedWritingBookSchema.safeParse({ revision: 0, book: next }).success)
    throw new Error(
      "The citation change is invalid. Your citations are unchanged and your entered details are retained.",
    );
  return {
    book: next,
    changed: true,
    createdId: result.createdId,
    removed: result.removed,
  };
}

/**
 * Chapters that cite a citation, in manuscript order and then trash. A
 * reference is never dropped or redirected, so these block deletion.
 */
export function citingChapters(
  book: WritingBook,
  citationId: string,
): { title: string; trashed: boolean }[] {
  const cites = (document: ManuscriptDocument) =>
    citedIds(document).has(citationId);
  return [
    ...orderedChapters(book)
      .filter((chapter) => cites(chapter.document))
      .map((chapter) => ({ title: chapter.title, trashed: false })),
    ...book.trash
      .filter((item) => cites(item.chapter.document))
      .map((item) => ({ title: item.chapter.title, trashed: true })),
  ];
}

function refuseCitedRemoval(book: WritingBook, citationId: string): void {
  const chapters = citingChapters(book, citationId);
  if (!chapters.length) return;
  const title = bookCitations(book).find(
    (item) => item.id === citationId,
  )?.title;
  const names = chapters.map(
    (chapter) =>
      `“${chapter.title}”${chapter.trashed ? " (in the trash)" : ""}`,
  );
  throw new Error(
    `“${title ?? "This citation"}” is still cited in ${listOf(names)}. Remove those citation references, then delete it. Nothing was changed.`,
  );
}

function listOf(items: readonly string[]): string {
  if (items.length < 3) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
