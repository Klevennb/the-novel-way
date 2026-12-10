import { readingText, type ReaderBook } from "./reader-content";
import type { ReadingPosition } from "./reading-state";

/** A position that exists in the current manuscript. */
export interface ResolvedPosition extends ReadingPosition {
  /** How the stored position was matched to current content. */
  match: "exact" | "block-moved" | "nearest-block" | "nearest-chapter";
}

const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));

/** Build a position, recording ordinals as the fallback hints. */
export function positionIn(
  book: ReaderBook,
  chapterId: string,
  blockId: string | null,
  offset = 0,
): ReadingPosition {
  const chapterIndex = book.chapters.findIndex(
    (chapter) => chapter.id === chapterId,
  );
  const blocks = book.chapters[chapterIndex]?.blocks;
  if (!blocks) throw new Error("This chapter is not in the book.");
  const blockIndex =
    blockId === null ? 0 : blocks.findIndex((block) => block.id === blockId);
  if (blockIndex < 0) throw new Error("This passage is not in the chapter.");
  const block = blockId === null ? undefined : blocks[blockIndex];
  return {
    chapterId,
    chapterIndex,
    blockId,
    blockIndex,
    offset: block ? clamp(offset, readingText(block).length) : 0,
  };
}

/**
 * Match a remembered position to the current manuscript. The identified
 * chapter and block win wherever they now are; otherwise the nearest
 * surviving block (or chapter) by its former order is used. Screen
 * coordinates are never part of the match. Null means there is nothing to
 * read, or no position was remembered.
 */
export function resolvePosition(
  book: ReaderBook,
  stored: ReadingPosition | null,
): ResolvedPosition | null {
  const first = book.chapters[0];
  if (!first) return null;
  if (!stored) return { ...positionIn(book, first.id, null), match: "exact" };
  const chapter = book.chapters.find((item) => item.id === stored.chapterId);
  if (!chapter) {
    const nearest =
      book.chapters[clamp(stored.chapterIndex, book.chapters.length - 1)] ??
      first;
    return { ...positionIn(book, nearest.id, null), match: "nearest-chapter" };
  }
  if (stored.blockId === null || !chapter.blocks.length)
    return {
      ...positionIn(book, chapter.id, null),
      match: stored.blockId === null ? "exact" : "nearest-block",
    };
  const blockIndex = chapter.blocks.findIndex(
    (block) => block.id === stored.blockId,
  );
  if (blockIndex >= 0) {
    const position = positionIn(
      book,
      chapter.id,
      stored.blockId,
      stored.offset,
    );
    return {
      ...position,
      match: blockIndex === stored.blockIndex ? "exact" : "block-moved",
    };
  }
  const nearest =
    chapter.blocks[clamp(stored.blockIndex, chapter.blocks.length - 1)];
  return {
    ...positionIn(book, chapter.id, nearest?.id ?? null),
    match: "nearest-block",
  };
}

/**
 * Smallest index in [0, count) for which `reached` holds, or `count` if
 * none does. `reached` must be monotonic: false, then only true.
 */
export function firstReached(
  count: number,
  reached: (index: number) => boolean,
): number {
  let low = 0;
  let high = count;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (reached(middle)) high = middle;
    else low = middle + 1;
  }
  return low;
}
