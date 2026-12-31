import { actOf } from "./chapter-acts";
import { orderedChapters, type WritingBook } from "./writing-book";

/**
 * Where a chapter now sits, in words, such as
 * "“Storm” is now chapter 3 of 9, in Act II." Acts are only mentioned
 * when the book has some.
 */
export function chapterPosition(
  book: WritingBook,
  chapterId: string,
): string | undefined {
  const chapters = orderedChapters(book);
  const index = chapters.findIndex((chapter) => chapter.id === chapterId);
  const chapter = chapters[index];
  if (!chapter) return undefined;
  const act = book.groups.find((group) => group.id === actOf(book, chapterId));
  const place = !book.groups.length
    ? ""
    : act
      ? `, in ${act.title}`
      : ", in no act";
  return `“${chapter.title}” is now chapter ${index + 1} of ${chapters.length}${place}.`;
}
