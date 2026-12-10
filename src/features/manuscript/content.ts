// Public editor-independent content contract for domain consumers.
export type {
  AvailablePicture,
  Block,
  ManuscriptDocument,
  MediaBlock,
  OmittedPicture,
  OmittedPictureSource,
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
export { documentSchema, omittedPictureSourceSchema } from "./validation";
export { isOmittedPicture } from "./document";
export { countWords, WORD_COUNT_VERSION } from "./word-count";
export { passageContextSchema } from "./notes";
export { excerptOf, resolvePassage } from "./passage-text";
export type { ResolvedPassage } from "./passage-text";
