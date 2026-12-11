import {
  applyMindMapCommand,
  type MindMapAction,
  nextCardPosition,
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
 * Copying adds an independent board card; other commands change only maps.
 * Manuscript, notes and activity are untouched.
 */
export function changeMindMaps(
  book: WritingBook,
  command: MindMapAction,
  ports: WritingPorts,
): BookMindMapChange {
  if (command.kind === "copy-node-to-board") {
    const node = book.mindMaps.maps
      .find((map) => map.id === command.mapId)
      ?.nodes.find((item) => item.id === command.id);
    if (!node)
      throw new Error("Restore the mind map and node before copying it.");
    const createdId = ports.id();
    const card = {
      id: createdId,
      kind: "idea" as const,
      title: node.title,
      body: node.body,
      chapterIds: [...node.chapterIds],
      position: nextCardPosition(book.ideaBoard),
    };
    const next = {
      ...book,
      ideaBoard: {
        ...book.ideaBoard,
        cards: [...book.ideaBoard.cards, card],
      },
    };
    if (!savedWritingBookSchema.safeParse({ revision: 0, book: next }).success)
      throw new Error(
        "The copy could not be created safely. Your node and board are unchanged.",
      );
    return { book: next, changed: true, createdId };
  }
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
