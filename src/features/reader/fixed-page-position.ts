import { chapterDestination, blockDestination } from "../print/content";
import type { ReaderBook } from "./reader-content";
import { positionIn, resolvePosition } from "./reading-position";
import type { ReadingPosition } from "./reading-state";

/** Resolve identity before looking up a page; old page numbers have no meaning in a new artifact. */
export function pageForPosition(
  book: ReaderBook,
  position: ReadingPosition | null,
  destinations: ReadonlyMap<string, number>,
): number {
  const place = resolvePosition(book, position);
  return place
    ? (destinations.get(
        place.blockId === null
          ? chapterDestination(place.chapterId)
          : blockDestination(place.chapterId, place.blockId),
      ) ??
        destinations.get(chapterDestination(place.chapterId)) ??
        1)
    : 1;
}

/** The first block starting on a page, or the block continuing from a previous page. */
export function positionForPage(
  book: ReaderBook,
  page: number,
  destinations: ReadonlyMap<string, number>,
): ReadingPosition | null {
  const chapter = book.chapters.find((item, index) => {
    const start = destinations.get(chapterDestination(item.id));
    const next = book.chapters[index + 1];
    return (
      start !== undefined &&
      page >= start &&
      (!next ||
        page < (destinations.get(chapterDestination(next.id)) ?? Infinity))
    );
  });
  if (!chapter) return null;
  const startsHere = chapter.blocks.find(
    (block) =>
      destinations.get(blockDestination(chapter.id, block.id)) === page,
  );
  const continuing = chapter.blocks
    .filter(
      (block) =>
        (destinations.get(blockDestination(chapter.id, block.id)) ?? Infinity) <
        page,
    )
    .at(-1);
  return positionIn(book, chapter.id, (startsHere ?? continuing)?.id ?? null);
}
