import {
  applyCitationCommand,
  type Citation,
  type CitationCommand,
} from "../citations/content";
import {
  bookCitations,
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
