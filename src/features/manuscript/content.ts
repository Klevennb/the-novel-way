// Public editor-independent content contract for domain consumers.
export type {
  Block,
  ManuscriptDocument,
  MediaBlock,
  PictureBlock,
  PlaceholderBlock,
  TextRun,
} from "./document";
export type {
  PassageContext,
  PictureAnchor,
  Position,
  RangeAnchor,
} from "./notes";
export { documentSchema } from "./validation";
export { countWords, WORD_COUNT_VERSION } from "./word-count";
export { passageContextSchema } from "./notes";
export { excerptOf, resolvePassage } from "./passage-text";
export type { ResolvedPassage } from "./passage-text";
