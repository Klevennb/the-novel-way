import { documentSchema } from "./validation";
import { notesSchema, trackedAnchorsSchema, type NoteAnchor } from "./notes";
import { EditorSession } from "./session";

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
  Note,
  NoteAnchor,
  PictureAnchor,
  Position,
  RangeAnchor,
  TrackedAnchor,
} from "./notes";
export type { PictureSource } from "./picture-view";
export type { EditorCommand } from "./commands";
export type { Footnote } from "./footnote-commands";
export { FootnoteError } from "./footnote-commands";
export {
  EDITOR_SHORTCUTS,
  describeShortcut,
  describeKeys,
  applePlatform,
  type EditorShortcut,
} from "./shortcuts";
export type { EditorSession } from "./session";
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
export { notesSchema, noteAnchorSchema, trackedAnchorsSchema } from "./notes";
export { countWords, WORD_COUNT_VERSION } from "./word-count";
export {
  DEFAULT_MARKER_STYLE,
  MARKER_SYMBOLS,
  markerLabel,
  type MarkerStyle,
} from "./marker-labels";

function open<T extends { id: string; anchor: NoteAnchor }>(
  raw: unknown,
  rawNotes: unknown,
  parse: (value: unknown) => T[],
) {
  const parsed = documentSchema.safeParse(raw);
  if (!parsed.success)
    return {
      kind: "read-only" as const,
      raw,
      rawNotes,
      reason: parsed.error.message,
    };
  try {
    return {
      kind: "editable" as const,
      session: new EditorSession(parsed.data, parse(rawNotes), parse),
    };
  } catch (error) {
    return {
      kind: "read-only" as const,
      raw,
      rawNotes,
      reason: error instanceof Error ? error.message : "Invalid editor input",
    };
  }
}

/** Fixture editor whose notes carry their experiment body text. */
export function openEditor(raw: unknown, rawNotes: unknown = []) {
  return open(raw, rawNotes, (value) => notesSchema.parse(value));
}

/** Production editor tracking note anchors only; note text stays outside. */
export function openAnchoredEditor(raw: unknown, rawAnchors: unknown = []) {
  return open(raw, rawAnchors, (value) => trackedAnchorsSchema.parse(value));
}
export { readPaste, plainTextPaste } from "./paste";
export type { PasteRemoval, PasteResult, PastedClipboard } from "./paste";
