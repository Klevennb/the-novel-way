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
/**
 * One place where the prose cites a source from the book's citations. It
 * keeps only the citation's identity, so editing the citation changes every
 * reference, and it shares the chapter's footnote numbering.
 */
export interface CitationReference {
  kind: "citation";
  id: string;
  citationId: string;
}
/** A numbered marker in a chapter's footnote sequence. */
export type Marker = FootnoteMarker | CitationReference;
/** Prose and markers in reading order. */
export type InlineRun = TextRun | Marker;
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
 * Each document uses the oldest version that can hold it: version 3 is
 * required exactly when a citation reference is present, otherwise version
 * 2 exactly when a footnote is present.
 */
export type DocumentVersion = 1 | 2 | 3;
export interface ManuscriptDocument {
  version: DocumentVersion;
  blocks: Block[];
}
export type PictureBlock = AvailablePicture | OmittedPicture;
export type PlaceholderBlock = Extract<Block, { kind: "picture-placeholder" }>;
/** Blocks placed between paragraphs: pictures and editor-only placeholders. */
export type MediaBlock = PictureBlock | PlaceholderBlock;

export const isOmittedPicture = (block: Block): block is OmittedPicture =>
  block.kind === "picture" && "omitted" in block;

export const isMarker = (run: InlineRun): run is Marker => "kind" in run;
export const isFootnote = (run: InlineRun): run is FootnoteMarker =>
  isMarker(run) && run.kind === "footnote";
export const isCitationReference = (run: InlineRun): run is CitationReference =>
  isMarker(run) && run.kind === "citation";

/** The prose runs of a block, leaving out markers. */
export const proseRuns = (runs: readonly InlineRun[]): TextRun[] =>
  runs.filter((run): run is TextRun => !isMarker(run));

/** A block's prose without markers, footnote text or citations. */
export function proseOf(block: Block): string {
  return "runs" in block
    ? block.runs.map((run) => (isMarker(run) ? "" : run.text)).join("")
    : "";
}

const blockMarkers = (blocks: readonly Block[]): Marker[] =>
  blocks.flatMap((block) =>
    "runs" in block ? block.runs.filter(isMarker) : [],
  );

/**
 * Footnotes and citation references in reading order with their chapter
 * numbers, starting at 1: both share one sequence.
 */
export function documentMarkers(
  document: ManuscriptDocument,
): (Marker & { number: number })[] {
  return blockMarkers(document.blocks).map((marker, index) => ({
    ...marker,
    number: index + 1,
  }));
}

/** Identities of the citations a document refers to. */
export function citedIds(document: ManuscriptDocument): Set<string> {
  return new Set(
    blockMarkers(document.blocks)
      .filter(isCitationReference)
      .map((reference) => reference.citationId),
  );
}

/** The oldest document version able to hold these blocks. */
export function documentVersionFor(blocks: readonly Block[]): DocumentVersion {
  const markers = blockMarkers(blocks);
  if (markers.some(isCitationReference)) return 3;
  return markers.length ? 2 : 1;
}
