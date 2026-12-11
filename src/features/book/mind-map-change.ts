import {
  applyMindMapCommand,
  type MindMapCommand,
} from "../brainstorming/content";
import {
  allChapters,
  orderedChapters,
  type WritingBook,
  type WritingPorts,
} from "./writing-book";
import { savedWritingBookSchema } from "./writing-validation";

export interface BookMindMapChange {
  book: WritingBook;
  changed: boolean;
  createdId?: string;
}

/**
 * Apply a mind-map command to the book. Chapter links resolve by identity:
 * new links need a live chapter, and links to trashed chapters stay intact.
 * Only the maps change; manuscript, notes, board and activity are untouched.
 */
export function changeMindMaps(
  book: WritingBook,
  command: MindMapCommand,
  ports: WritingPorts,
): BookMindMapChange {
  const result = applyMindMapCommand(book.mindMaps, command, {
    id: ports.id,
    now: ports.now,
    liveChapterIds: new Set(orderedChapters(book).map((chapter) => chapter.id)),
    knownChapterIds: new Set(allChapters(book).map((chapter) => chapter.id)),
  });
  if (!result.changed) return { book, changed: false };
  const next = { ...book, mindMaps: result.mindMaps };
  if (!savedWritingBookSchema.safeParse({ revision: 0, book: next }).success)
    throw new Error("The mind map change is invalid. Your maps are unchanged.");
  return { book: next, changed: true, createdId: result.createdId };
}
