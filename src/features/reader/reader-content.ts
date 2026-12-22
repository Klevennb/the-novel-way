import {
  bookCitations,
  bookMarkerStyle,
  manuscriptProjection,
  type WritingBook,
} from "../book";
import type { Citation } from "../citations/content";
import type { Block, InlineRun, TextRun } from "../manuscript";
import { markerLabel, type MarkerStyle } from "../manuscript/content";

/**
 * A footnote or citation reference as a reader sees it, labeled in the
 * book's style. A reference carries only its cited source's details, or
 * null when that source is no longer in the book.
 */
export type ReaderMarker = { id: string; number: number; label: string } & (
  | { kind: "footnote"; body: string }
  | { kind: "citation"; citation: Citation | null }
);
export type ReaderRun = TextRun | ReaderMarker;
export type ReaderTextBlock =
  | { id: string; kind: "paragraph" | "quotation"; runs: ReaderRun[] }
  | { id: string; kind: "heading"; level: 1 | 2 | 3; runs: ReaderRun[] };
export type ReaderBlock =
  | ReaderTextBlock
  | { id: string; kind: "scene-break" }
  | {
      id: string;
      kind: "picture";
      assetId: string;
      caption: string;
      /** Empty for a decorative picture. */
      alt: string;
      width: "small" | "medium" | "full";
    }
  /** A picture a book transfer left out: only its caption is reader-facing. */
  | { id: string; kind: "caption"; caption: string };
export interface ReaderChapter {
  id: string;
  title: string;
  blocks: ReaderBlock[];
}
export interface ReaderBook {
  title: string;
  chapters: ReaderChapter[];
}

export const isReaderMarker = (run: ReaderRun): run is ReaderMarker =>
  "kind" in run;

/** Only the fields a reader may see; a source's identity is kept for keys. */
const readerCitation = (citation: Citation): Citation => ({
  id: citation.id,
  kind: citation.kind,
  title: citation.title,
  creators: citation.creators,
  publication: citation.publication,
  published: citation.published,
  url: citation.url,
  details: citation.details,
});

/** Labels markers in reading order across one chapter's blocks. */
interface ChapterMarkers {
  style: MarkerStyle;
  citations: ReadonlyMap<string, Citation>;
  count: number;
}

function runs(items: readonly InlineRun[], markers: ChapterMarkers) {
  return items.map((run): ReaderRun => {
    if (!("kind" in run)) return { text: run.text, marks: [...run.marks] };
    const number = ++markers.count;
    const base = {
      id: run.id,
      number,
      label: markerLabel(number, markers.style),
    };
    if (run.kind === "footnote")
      return { ...base, kind: "footnote", body: run.body };
    const cited = markers.citations.get(run.citationId);
    return {
      ...base,
      kind: "citation",
      citation: cited ? readerCitation(cited) : null,
    };
  });
}

/** Copy only reader-facing fields; anything else is never read. */
function readerBlock(
  block: Block,
  markers: ChapterMarkers,
): ReaderBlock | undefined {
  switch (block.kind) {
    case "paragraph":
    case "quotation":
      return {
        id: block.id,
        kind: block.kind,
        runs: runs(block.runs, markers),
      };
    case "heading":
      return {
        id: block.id,
        kind: "heading",
        level: block.level,
        runs: runs(block.runs, markers),
      };
    case "scene-break":
      return { id: block.id, kind: "scene-break" };
    case "picture":
      if ("assetId" in block)
        return {
          id: block.id,
          kind: "picture",
          assetId: block.assetId,
          caption: block.caption,
          alt: block.decorative ? "" : block.alt,
          width: block.width,
        };
      return block.caption
        ? { id: block.id, kind: "caption", caption: block.caption }
        : undefined;
    default:
      // Placeholders and any unrecognized block are not reader content.
      return undefined;
  }
}

/**
 * The reader's view of the manuscript, built from the book's reader-facing
 * projection: chapters in manuscript order with their titles and content.
 * Notes, excerpts, guidance, statuses, targets, groups, goals and activity
 * are absent from that projection and so cannot be rendered. Footnotes and
 * the sources chapters cite are reader-facing; uncited sources are not.
 */
export function readerBook(book: WritingBook): ReaderBook {
  const projection = manuscriptProjection(book);
  const style = bookMarkerStyle(book);
  const citations = new Map(
    bookCitations(book).map((citation) => [citation.id, citation]),
  );
  return {
    title: projection.title,
    chapters: projection.chapters.map((chapter) => {
      // Each chapter restarts its sequence, as in the editor.
      const markers: ChapterMarkers = { style, citations, count: 0 };
      return {
        id: chapter.id,
        title: chapter.title,
        blocks: chapter.document.blocks.flatMap(
          (block) => readerBlock(block, markers) ?? [],
        ),
      };
    }),
  };
}

/**
 * The text a reading offset counts through. Markers are not text: offsets
 * are unchanged by adding, removing or relabeling them.
 */
export function readingText(block: ReaderBlock): string {
  if ("runs" in block)
    return block.runs
      .map((run) => (isReaderMarker(run) ? "" : run.text))
      .join("");
  return block.kind === "scene-break" ? "" : block.caption;
}

/** A chapter with no visible reading text or pictures. */
export const isTitleOnly = (chapter: ReaderChapter): boolean =>
  chapter.blocks.every(
    (block) => "runs" in block && !readingText(block).trim(),
  );
