import { z } from "zod";
import {
  bookCitations,
  bookMarkerStyle,
  manuscriptProjection,
  type WritingBook,
} from "../book";
import type { Block } from "../manuscript";
import {
  ChapterNotes,
  isMarkerRun,
  printNoteSchema,
  printRunSchema,
} from "./print-notes";

const id = z.string().min(1);
const runsSchema = z.array(printRunSchema);
/**
 * Reader-facing content in printable form. Each variant lists only the
 * fields print needs; strict objects refuse anything else, so author-only
 * material cannot reach the renderer even by mistake.
 */
export const printBlockSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    id,
    kind: z.enum(["paragraph", "quotation"]),
    runs: runsSchema,
  }),
  z.strictObject({
    id,
    kind: z.literal("heading"),
    level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    runs: runsSchema,
  }),
  z.strictObject({ id, kind: z.literal("scene-break") }),
  z.strictObject({
    id,
    kind: z.literal("picture"),
    assetId: id,
    caption: z.string(),
    width: z.enum(["small", "medium", "full"]),
  }),
  /** A picture a book transfer left out: only its caption prints. */
  z.strictObject({ id, kind: z.literal("caption"), caption: z.string() }),
]);
export type PrintBlock = z.infer<typeof printBlockSchema>;

/** Marker identities in reading order across a chapter's blocks. */
const chapterMarkers = (blocks: readonly PrintBlock[]): string[] =>
  blocks.flatMap((block) =>
    "runs" in block
      ? block.runs.flatMap((run) => (isMarkerRun(run) ? [run.marker] : []))
      : [],
  );

const printChapterSchema = z
  .strictObject({
    id,
    title: z.string().min(1),
    blocks: z.array(printBlockSchema),
    /**
     * One entry per marker, in the order the markers appear. A chapter
     * without markers may leave it out.
     */
    notes: z.array(printNoteSchema).optional(),
  })
  .refine(
    (chapter) =>
      JSON.stringify(chapterMarkers(chapter.blocks)) ===
      JSON.stringify((chapter.notes ?? []).map((note) => note.id)),
    "Each marker must have exactly one entry, in reading order.",
  );

export const printManuscriptSchema = z
  .strictObject({
    title: z.string().min(1),
    chapters: z.array(printChapterSchema).min(1),
  })
  .refine(
    (book) =>
      new Set(book.chapters.map((chapter) => chapter.id)).size ===
      book.chapters.length,
    "Chapter identities must be unique.",
  );
export type PrintManuscript = z.infer<typeof printManuscriptSchema>;
export type PrintChapter = PrintManuscript["chapters"][number];

export const untitledBook = "Untitled book";
export const untitledChapter = (index: number) =>
  `Untitled chapter ${index + 1}`;

/** Copy only reader-facing fields; anything else is never read. */
function printBlock(block: Block, notes: ChapterNotes): PrintBlock | undefined {
  switch (block.kind) {
    case "paragraph":
    case "quotation":
      return { id: block.id, kind: block.kind, runs: notes.runs(block.runs) };
    case "heading":
      return {
        id: block.id,
        kind: "heading",
        level: block.level,
        runs: notes.runs(block.runs),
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
          width: block.width,
        };
      return block.caption
        ? { id: block.id, kind: "caption", caption: block.caption }
        : undefined;
    default:
      // Placeholders and anything unrecognized are not printed.
      return undefined;
  }
}

/**
 * The printable manuscript, built from the book's reader-facing projection:
 * every active chapter in order, including title-only ones. Notes, excerpts,
 * guidance, statuses, targets, groups, goals, activity, trash and writing
 * preferences are absent from that projection and so cannot be printed.
 * Footnotes print with their text and citation references with their
 * source's details; sources no chapter cites are never read. Markers are
 * labeled in the book's style and restart in each chapter, as in the editor.
 * Returns undefined when the book has no chapters to print, and throws
 * `MissingCitationError` when a reference's source is gone.
 */
export function printManuscript(
  book: WritingBook,
): PrintManuscript | undefined {
  const projection = manuscriptProjection(book);
  if (!projection.chapters.length) return undefined;
  const style = bookMarkerStyle(book);
  const citations = new Map(
    bookCitations(book).map((citation) => [citation.id, citation]),
  );
  return {
    title: projection.title.trim() ? projection.title : untitledBook,
    chapters: projection.chapters.map((chapter, index) => {
      const title = chapter.title.trim()
        ? chapter.title
        : untitledChapter(index);
      const notes = new ChapterNotes(style, citations, title);
      const blocks = chapter.document.blocks.flatMap(
        (block) => printBlock(block, notes) ?? [],
      );
      return { id: chapter.id, title, blocks, notes: notes.notes };
    }),
  };
}

/** Stored pictures the manuscript prints, each once, in reading order. */
export function printPictureIds(manuscript: PrintManuscript): string[] {
  const ids = manuscript.chapters.flatMap((chapter) =>
    chapter.blocks.flatMap((block) =>
      block.kind === "picture" ? [block.assetId] : [],
    ),
  );
  return [...new Set(ids)];
}
