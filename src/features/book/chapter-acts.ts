import type { WritingBook } from "./writing-book";

/** The act a chapter belongs to, or null when it is in no act. */
export function actOf(book: WritingBook, chapterId: string): string | null {
  return (
    book.groups.find((group) => group.chapterIds.includes(chapterId))?.id ??
    null
  );
}

/** Put a chapter in one act, or in none, leaving its position alone. */
export function withAct(
  book: WritingBook,
  chapterId: string,
  groupId: string | null,
): WritingBook {
  return {
    ...book,
    groups: book.groups.map((group) => {
      const others = group.chapterIds.filter((id) => id !== chapterId);
      return {
        ...group,
        chapterIds: group.id === groupId ? [...others, chapterId] : others,
      };
    }),
  };
}
