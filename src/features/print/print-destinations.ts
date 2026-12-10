/** Distinct namespaces and tuple encoding prevent valid chapter/block ID collisions. */
export const chapterDestination = (chapterId: string): string =>
  `chapter:${JSON.stringify([chapterId])}`;
export const blockDestination = (chapterId: string, blockId: string): string =>
  `block:${JSON.stringify([chapterId, blockId])}`;
