import { manuscriptProjection, type WritingBook } from "../book";
import type { Block, InlineRun, TextRun } from "../manuscript";
import { proseRuns } from "../manuscript/content";

export type ReaderTextBlock =
  | { id: string; kind: "paragraph" | "quotation"; runs: TextRun[] }
  | { id: string; kind: "heading"; level: 1 | 2 | 3; runs: TextRun[] };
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

// Footnote markers are not yet shown here; their prose stays intact.
const runs = (items: readonly InlineRun[]): TextRun[] =>
  proseRuns(items).map((run) => ({ text: run.text, marks: [...run.marks] }));

/** Copy only reader-facing fields; anything else is never read. */
function readerBlock(block: Block): ReaderBlock | undefined {
  switch (block.kind) {
    case "paragraph":
    case "quotation":
      return { id: block.id, kind: block.kind, runs: runs(block.runs) };
    case "heading":
      return {
        id: block.id,
        kind: "heading",
        level: block.level,
        runs: runs(block.runs),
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
 * are absent from that projection and so cannot be rendered.
 */
export function readerBook(book: WritingBook): ReaderBook {
  const projection = manuscriptProjection(book);
  return {
    title: projection.title,
    chapters: projection.chapters.map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      blocks: chapter.document.blocks.flatMap(
        (block) => readerBlock(block) ?? [],
      ),
    })),
  };
}

/** The text a reading offset counts through, as the reader renders it. */
export function readingText(block: ReaderBlock): string {
  if ("runs" in block) return block.runs.map((run) => run.text).join("");
  return block.kind === "scene-break" ? "" : block.caption;
}

/** A chapter with no visible reading text or pictures. */
export const isTitleOnly = (chapter: ReaderChapter): boolean =>
  chapter.blocks.every(
    (block) => "runs" in block && !readingText(block).trim(),
  );
