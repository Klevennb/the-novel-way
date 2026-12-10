/** A chapter's physical pages in the PDF, counted from 1. */
export interface ChapterPages {
  id: string;
  title: string;
  start: number;
  end: number;
}

/**
 * One immutable PDF and the page facts read back from its own bytes. Fixed
 * pages, the download and page counts all use this single artifact.
 */
export interface PrintArtifact {
  /** The `printKey` of the input it was made from. */
  key: string;
  bytes: Uint8Array<ArrayBuffer>;
  totalPages: number;
  frontMatterPages: number;
  chapters: ChapterPages[];
  passes: number;
  elapsedMs: number;
  /** Present only when generation was asked to verify its own output. */
  diagnostics?: PrintDiagnostics;
}
/**
 * Facts read from every page for verification and measurement. Reading them
 * costs main-thread time, so ordinary printing does not ask for them.
 */
export interface PrintDiagnostics {
  /** Extracted text, one line per page. */
  text: string;
  tagged: boolean;
  contentLinks: number;
}

/** The PDF's page facts contradict the rules every artifact must meet. */
export class PageRangeError extends Error {
  constructor(detail: string) {
    super(
      `The PDF's chapter pages are inconsistent (${detail}); no PDF was published.`,
    );
    this.name = "PageRangeError";
  }
}

/**
 * Chapter ranges from each chapter's first page. Every chapter starts on a
 * fresh page after the previous one, so ranges are contiguous and nonempty;
 * the pages before the first chapter are front matter, and front matter plus
 * every chapter's pages equals the total.
 */
export function chapterRanges(
  starts: readonly { id: string; title: string; start: number }[],
  totalPages: number,
): { chapters: ChapterPages[]; frontMatterPages: number } {
  if (!Number.isInteger(totalPages) || totalPages < 1)
    throw new PageRangeError("no pages");
  if (!starts.length) throw new PageRangeError("no chapters");
  const chapters = starts.map((chapter, index) => {
    const next = starts[index + 1];
    const end = next ? next.start - 1 : totalPages;
    if (!Number.isInteger(chapter.start) || chapter.start < 1)
      throw new PageRangeError("a chapter has no first page");
    if (end < chapter.start)
      throw new PageRangeError("a chapter does not start on a new page");
    return { id: chapter.id, title: chapter.title, start: chapter.start, end };
  });
  return { chapters, frontMatterPages: (starts[0]?.start ?? 1) - 1 };
}

export const pageCount = (chapter: ChapterPages) =>
  chapter.end - chapter.start + 1;
