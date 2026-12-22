import { z } from "zod";
import { manuscriptProjection, type WritingBook } from "../book";
import type { Block, InlineRun } from "../manuscript";
import { proseRuns } from "../manuscript/content";

const id = z.string().min(1);
const runsSchema = z.array(
  z.strictObject({
    text: z.string(),
    marks: z.array(z.enum(["bold", "italic"])),
  }),
);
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

export const printManuscriptSchema = z
  .strictObject({
    title: z.string().min(1),
    chapters: z
      .array(
        z.strictObject({
          id,
          title: z.string().min(1),
          blocks: z.array(printBlockSchema),
        }),
      )
      .min(1),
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

// Footnote markers are not yet shown here; their prose stays intact.
const runs = (items: readonly InlineRun[]) =>
  proseRuns(items).map((run) => ({ text: run.text, marks: [...run.marks] }));

/** Copy only reader-facing fields; anything else is never read. */
function printBlock(block: Block): PrintBlock | undefined {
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
 * Returns undefined when the book has no chapters to print.
 */
export function printManuscript(
  book: WritingBook,
): PrintManuscript | undefined {
  const projection = manuscriptProjection(book);
  if (!projection.chapters.length) return undefined;
  return {
    title: projection.title.trim() ? projection.title : untitledBook,
    chapters: projection.chapters.map((chapter, index) => ({
      id: chapter.id,
      title: chapter.title.trim() ? chapter.title : untitledChapter(index),
      blocks: chapter.document.blocks.flatMap(
        (block) => printBlock(block) ?? [],
      ),
    })),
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
