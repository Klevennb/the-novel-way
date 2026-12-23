import { PageRangeError } from "./artifact";
import { emptyNotePlan, samePlan, type NotePlan } from "./note-plan";
import type { FrontMatter } from "./print-layout";

/** Contents page numbers must settle within this many layout passes. */
export const MAX_PRINT_PASSES = 3;
/**
 * Entries need a pass to find their markers, one to place them and one to
 * confirm; markers moving across pages as space is reserved take more.
 */
export const MAX_NOTE_PASSES = 8;

/** Each chapter's first physical page, by chapter ID. */
export type ChapterStarts = Readonly<Record<string, number>>;

/** The contents never agreed with the pages it described. */
export class ContentsNotSettledError extends Error {
  constructor(passes: number) {
    super(
      `The contents page numbers still changed after ${passes} layout passes, so no PDF was made. Try again, or turn off “Contents” under Front matter to make the PDF without it.`,
    );
    this.name = "ContentsNotSettledError";
  }
}

const sameStarts = (a: ChapterStarts, b: ChapterStarts) => {
  const keys = Object.keys(b);
  return (
    Object.keys(a).length === keys.length && keys.every((id) => a[id] === b[id])
  );
};

/** The entries' places never agreed with where their markers printed. */
export class NotesNotSettledError extends Error {
  constructor(passes: number) {
    super(
      `The footnote and citation entries still moved after ${passes} layout passes, so no PDF was made. Change the text size, line spacing or page size under Print layout, and the PDF will be made again.`,
    );
    this.name = "NotesNotSettledError";
  }
}

/** What a pass prints that depends on earlier passes. */
export interface PassInput {
  /** Chapter starts the contents print. */
  starts: ChapterStarts;
  /** Where entries go, from the markers the previous pass printed. */
  plan: NotePlan;
}

/**
 * Lay out until everything printed from page facts agrees with the
 * finished pages. Each pass prints the chapter starts and entry plan
 * derived from the one before; the result is accepted only when what it
 * printed is what it produced, so every contents number matches its
 * chapter's destination and every entry sits on its marker's page, linked
 * to where the marker printed. Without contents or markers nothing printed
 * depends on page facts and one pass suffices.
 */
export async function settleLayout<T extends PassInput>(
  needs: { contents: boolean; notes: boolean },
  layOut: (printed: PassInput, pass: number) => Promise<T>,
  maxPasses = needs.notes ? MAX_NOTE_PASSES : MAX_PRINT_PASSES,
): Promise<{ result: T; passes: number }> {
  let printed: PassInput = { starts: {}, plan: emptyNotePlan() };
  let notesSettled = true;
  for (let pass = 1; pass <= maxPasses; pass++) {
    const result = await layOut(printed, pass);
    const startsSettled =
      !needs.contents || sameStarts(printed.starts, result.starts);
    notesSettled = !needs.notes || samePlan(printed.plan, result.plan);
    if (startsSettled && notesSettled) return { result, passes: pass };
    printed = { starts: result.starts, plan: result.plan };
  }
  throw notesSettled
    ? new ContentsNotSettledError(maxPasses)
    : new NotesNotSettledError(maxPasses);
}

/** Settle contents page numbers alone, for a book without markers. */
export async function settlePages<T extends { starts: ChapterStarts }>(
  contents: boolean,
  layOut: (printed: ChapterStarts, pass: number) => Promise<T>,
  maxPasses = MAX_PRINT_PASSES,
): Promise<{ result: T; passes: number }> {
  const settled = await settleLayout(
    { contents, notes: false },
    async (printed, pass) => {
      const value = await layOut(printed.starts, pass);
      return { value, starts: value.starts, plan: printed.plan };
    },
    maxPasses,
  );
  return { result: settled.result.value, passes: settled.passes };
}

/**
 * The front matter a finished PDF must hold: none when none was chosen,
 * exactly the title page when only it was chosen, and at least one contents
 * page after it otherwise (long contents continue onto further pages).
 */
export function checkFrontMatter(
  frontMatter: FrontMatter,
  frontMatterPages: number,
): void {
  const titlePages = frontMatter.titlePage ? 1 : 0;
  const fits = frontMatter.contents
    ? frontMatterPages > titlePages
    : frontMatterPages === titlePages;
  if (!fits)
    throw new PageRangeError(
      `${frontMatterPages} front matter pages for the chosen title page and contents`,
    );
}
