import { orderedChapters } from "./writing-book";
import type { WritingSession } from "./writing-session";
import {
  parseWritingPlace,
  rememberPlace,
  type Cursor,
  type WritingPlaces,
} from "./writing-place";

export interface PlaceEditor {
  cursor(): Cursor | undefined;
  placeCursor(cursor: Cursor, reveal: boolean): void;
  /** False while the editor shows a failure instead of the chapter. */
  usable(): boolean;
  scrollY(): number;
}

/**
 * Remembers and restores the author's place in one book on this device.
 * The book opens on its last edited chapter, which the workspace selects;
 * this adds the cursor there and, if it was left open, the scroll position.
 */
export function createPlaceMemory(
  session: WritingSession,
  places: WritingPlaces,
  editor: PlaceEditor,
) {
  const bookId = session.state.book.id;
  let place = parseWritingPlace(places.load(bookId));
  const chapterIds = () =>
    orderedChapters(session.state.book).map((chapter) => chapter.id);
  const current = () =>
    session.hasActiveChapter ? session.activeChapter.id : undefined;
  return {
    /** The last visit's scroll position, when its chapter is open. */
    openingScroll: () =>
      place && place.chapterId === current() ? place.scrollY : undefined,
    remember() {
      const chapterId = current();
      const cursor = editor.cursor();
      if (!chapterId || !cursor || !editor.usable()) return;
      place = rememberPlace(
        place,
        { chapterId, scrollY: editor.scrollY(), cursor },
        chapterIds(),
      );
      places.save(bookId, place);
    },
    /** Put the cursor where the author left this chapter, if known. */
    returnToCursor(reveal: boolean) {
      const cursor = place?.cursors[current() ?? ""];
      if (cursor) editor.placeCursor(cursor, reveal);
    },
  };
}
