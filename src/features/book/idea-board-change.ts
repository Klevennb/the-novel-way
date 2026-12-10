import {
  applyIdeaBoardCommand,
  type IdeaBoardCommand,
} from "../brainstorming/content";
import {
  allChapters,
  orderedChapters,
  type WritingBook,
  type WritingPorts,
} from "./writing-book";
import { savedWritingBookSchema } from "./writing-validation";

export interface BookIdeaBoardChange {
  book: WritingBook;
  changed: boolean;
  createdId?: string;
}

/**
 * Apply a board command to the book. Chapter links resolve by identity:
 * new links need a live chapter, and links to trashed chapters stay intact.
 * Only the board changes; manuscript, notes and activity are untouched.
 */
export function changeIdeaBoard(
  book: WritingBook,
  command: IdeaBoardCommand,
  ports: WritingPorts,
): BookIdeaBoardChange {
  const result = applyIdeaBoardCommand(book.ideaBoard, command, {
    id: ports.id,
    now: ports.now,
    liveChapterIds: new Set(orderedChapters(book).map((chapter) => chapter.id)),
    knownChapterIds: new Set(allChapters(book).map((chapter) => chapter.id)),
  });
  if (!result.changed) return { book, changed: false };
  const next = { ...book, ideaBoard: result.board };
  if (!savedWritingBookSchema.safeParse({ revision: 0, book: next }).success)
    throw new Error("The board change is invalid. Your board is unchanged.");
  return { book: next, changed: true, createdId: result.createdId };
}
