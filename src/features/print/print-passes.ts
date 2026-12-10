import { PageRangeError } from "./artifact";
import type { FrontMatter } from "./print-layout";

/** Contents page numbers must settle within this many layout passes. */
export const MAX_PRINT_PASSES = 3;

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

/**
 * Lay out until the printed contents agree with the finished pages. Each
 * pass prints the chapter starts measured by the one before; the result is
 * accepted only when the starts it printed are the starts it produced, so
 * every printed number matches its chapter's destination. Without contents
 * nothing printed depends on page numbers and one pass suffices.
 */
export async function settlePages<T extends { starts: ChapterStarts }>(
  contents: boolean,
  layOut: (printed: ChapterStarts, pass: number) => Promise<T>,
  maxPasses = MAX_PRINT_PASSES,
): Promise<{ result: T; passes: number }> {
  let printed: ChapterStarts = {};
  for (let pass = 1; pass <= maxPasses; pass++) {
    const result = await layOut(printed, pass);
    if (!contents || sameStarts(printed, result.starts))
      return { result, passes: pass };
    printed = result.starts;
  }
  throw new ContentsNotSettledError(maxPasses);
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
