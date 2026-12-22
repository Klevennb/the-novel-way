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
  FootnoteMarker,
  InlineRun,
} from "./document";
export type {
  PassageContext,
  PictureAnchor,
  Position,
  RangeAnchor,
} from "./notes";
export { documentSchema, omittedPictureSourceSchema } from "./validation";
export {
  documentFootnotes,
  isFootnote,
  isOmittedPicture,
  proseOf,
  proseRuns,
} from "./document";
export { countWords, WORD_COUNT_VERSION } from "./word-count";
export { passageContextSchema } from "./notes";
export { excerptOf, resolvePassage } from "./passage-text";
export type { ResolvedPassage } from "./passage-text";
