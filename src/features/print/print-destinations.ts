/** Distinct namespaces and tuple encoding prevent valid chapter/block ID collisions. */
export const chapterDestination = (chapterId: string): string =>
  `chapter:${JSON.stringify([chapterId])}`;
export const blockDestination = (chapterId: string, blockId: string): string =>
  `block:${JSON.stringify([chapterId, blockId])}`;
/** A footnote or cited source's entry at the foot of its marker's page. */
export const noteDestination = (chapterId: string, noteId: string): string =>
  `note:${JSON.stringify([chapterId, noteId])}`;
/** The marker occurrence in the text that an entry returns to. */
export const markerDestination = (chapterId: string, noteId: string): string =>
  `marker:${JSON.stringify([chapterId, noteId])}`;
