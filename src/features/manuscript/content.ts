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
  CitationReference,
  DocumentVersion,
  FootnoteMarker,
  InlineRun,
  Marker,
} from "./document";
export type {
  PassageContext,
  PictureAnchor,
  Position,
  RangeAnchor,
} from "./notes";
export { documentSchema, omittedPictureSourceSchema } from "./validation";
export {
  citedIds,
  documentMarkers,
  isCitationReference,
  isFootnote,
  isMarker,
  isOmittedPicture,
  proseOf,
  proseRuns,
} from "./document";
export { countWords, WORD_COUNT_VERSION } from "./word-count";
export {
  DEFAULT_MARKER_STYLE,
  MARKER_SYMBOLS,
  markerLabel,
  type MarkerStyle,
} from "./marker-labels";
export { passageContextSchema } from "./notes";
export { excerptOf, resolvePassage } from "./passage-text";
export type { ResolvedPassage } from "./passage-text";
