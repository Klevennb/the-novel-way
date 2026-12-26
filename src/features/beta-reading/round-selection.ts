/**
 * Which chapters a beta reading round offers. A whole-manuscript round
 * follows the book, so chapters added later are included. An explicit choice
 * holds chapter identities only: inserting, reordering or removing chapters
 * never adds to it, and a chosen chapter restored from the trash returns.
 */
export type RoundSelection =
  { kind: "manuscript" } | { kind: "chapters"; chapterIds: readonly string[] };

export const WHOLE_MANUSCRIPT: RoundSelection = { kind: "manuscript" };
export const NO_CHAPTERS: RoundSelection = { kind: "chapters", chapterIds: [] };

/** The selection as chapters of the current manuscript, in its order. */
export interface ResolvedSelection {
  chapterIds: string[];
  /** Chosen chapters no longer in the manuscript, such as trashed ones. */
  absent: number;
}

const chosen = (selection: RoundSelection): readonly string[] =>
  selection.kind === "chapters" ? selection.chapterIds : [];

/** Add chapters to an explicit choice; a chapter is never chosen twice. */
export function withChapters(
  selection: RoundSelection,
  chapterIds: readonly string[],
): RoundSelection {
  const ids = [...new Set([...chosen(selection), ...chapterIds])];
  return { kind: "chapters", chapterIds: ids };
}

/** Remove one chapter from an explicit choice. */
export function withoutChapter(
  selection: RoundSelection,
  chapterId: string,
): RoundSelection {
  return {
    kind: "chapters",
    chapterIds: chosen(selection).filter((id) => id !== chapterId),
  };
}

/**
 * The chapters from one to another inclusive, in manuscript order, whichever
 * end is named first. The range is resolved now: chapters inserted inside it
 * later are not part of it.
 */
export function chapterRange(
  order: readonly string[],
  from: string,
  to: string,
): string[] {
  const start = order.indexOf(from);
  const end = order.indexOf(to);
  if (start < 0 || end < 0) return [];
  return order.slice(Math.min(start, end), Math.max(start, end) + 1);
}

export function resolveSelection(
  selection: RoundSelection,
  order: readonly string[],
): ResolvedSelection {
  if (selection.kind === "manuscript")
    return { chapterIds: [...order], absent: 0 };
  const wanted = new Set(selection.chapterIds);
  const present = order.filter((id) => wanted.has(id));
  return { chapterIds: present, absent: wanted.size - present.length };
}
