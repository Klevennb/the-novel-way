export { chapterNotesSchema, createChapterNote } from "./chapter-notes";
export type { ChapterNote } from "./chapter-notes";
export {
  applyPassageAnchors,
  bookNotesSchema,
  passageBookNotesSchema,
  createPassageNote,
  isAttachable,
  reattachNote,
  reconcileAnchor,
  trackedPassages,
} from "./passage-notes";
export type {
  AttachableAnchor,
  BookNote,
  PassageAnchor,
  PictureAnchor,
  TrackedPassage,
} from "./passage-notes";
export { mountChapterNotesView } from "./chapter-notes-view";
