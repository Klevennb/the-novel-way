export type Emphasis = "bold" | "italic";
export interface TextRun {
  text: string;
  marks: Emphasis[];
}
/**
 * A reader-facing footnote placed at one point in the prose. Its marker
 * occupies one position for offsets but contributes no words, and its plain
 * text body is never part of the surrounding prose.
 */
export interface FootnoteMarker {
  kind: "footnote";
  id: string;
  body: string;
}
/** Prose and footnote markers in reading order. */
export type InlineRun = TextRun | FootnoteMarker;
export type TextBlock =
  | { id: string; kind: "paragraph" | "quotation"; runs: InlineRun[] }
  | { id: string; kind: "heading"; level: 1 | 2 | 3; runs: InlineRun[] };
/**
 * Identifying details of a picture file a book transfer deliberately left
 * out. They describe the original file only; they never refer to a stored
 * asset, so they are never matched to pictures already in a book.
 */
export interface OmittedPictureSource {
  name: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp";
  size: number;
  width: number;
  height: number;
  sha256: string;
}
interface PictureFields {
  id: string;
  kind: "picture";
  caption: string;
  alt: string;
  decorative: boolean;
  width: "small" | "medium" | "full";
}
/** A picture whose file is stored in this browser. */
export type AvailablePicture = PictureFields & { assetId: string };
/** A picture whose file was omitted by a book transfer and awaits reattaching. */
export type OmittedPicture = PictureFields & { omitted: OmittedPictureSource };
export type Block =
  | TextBlock
  | { id: string; kind: "scene-break" }
  | AvailablePicture
  | OmittedPicture
  | { id: string; kind: "picture-placeholder"; description: string };
/**
 * Each document uses the oldest version that can hold it: version 2 is
 * required exactly when a footnote marker is present.
 */
export interface ManuscriptDocument {
  version: 1 | 2;
  blocks: Block[];
}
export type PictureBlock = AvailablePicture | OmittedPicture;
export type PlaceholderBlock = Extract<Block, { kind: "picture-placeholder" }>;
/** Blocks placed between paragraphs: pictures and editor-only placeholders. */
export type MediaBlock = PictureBlock | PlaceholderBlock;

export const isOmittedPicture = (block: Block): block is OmittedPicture =>
  block.kind === "picture" && "omitted" in block;

export const isFootnote = (run: InlineRun): run is FootnoteMarker =>
  "kind" in run && run.kind === "footnote";

/** The prose runs of a block, leaving out footnote markers. */
export const proseRuns = (runs: readonly InlineRun[]): TextRun[] =>
  runs.filter((run): run is TextRun => !isFootnote(run));

/** A block's prose without footnote markers or their text. */
export function proseOf(block: Block): string {
  return "runs" in block
    ? block.runs.map((run) => (isFootnote(run) ? "" : run.text)).join("")
    : "";
}

/** Footnotes in reading order with their chapter numbers, starting at 1. */
export function documentFootnotes(
  document: ManuscriptDocument,
): (FootnoteMarker & { number: number })[] {
  return document.blocks
    .flatMap((block) => ("runs" in block ? block.runs.filter(isFootnote) : []))
    .map((marker, index) => ({ ...marker, number: index + 1 }));
}

/** The oldest document version able to hold these blocks. */
export const documentVersionFor = (blocks: readonly Block[]): 1 | 2 =>
  blocks.some((block) => "runs" in block && block.runs.some(isFootnote))
    ? 2
    : 1;
