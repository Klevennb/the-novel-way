import type { PrintSnapshot, PublishedArtifact } from "../print";

/** One chapter's pages, read from a PDF's own chapter destinations. */
export interface ChapterPrintPages {
  id: string;
  title: string;
  start: number;
  end: number;
  pages: number;
}
/** Page facts of one finished PDF, labeled with the saved book it shows. */
export interface PrintPageCounts {
  revision: number;
  madeAt: string;
  totalPages: number;
  frontMatterPages: number;
  chapters: ChapterPrintPages[];
}
export type PrintPagesState =
  /** No PDF has finished yet: no words-per-page guess is ever shown. */
  | { kind: "calculating" }
  /** Counted from the PDF of the saved revision progress shows. */
  | { kind: "current"; counts: PrintPageCounts }
  /** Last-known counts while a PDF for newer inputs is prepared or checked. */
  | { kind: "out-of-date"; counts: PrintPageCounts }
  | {
      kind: "failed";
      message: string;
      /** Whether asking again can help; otherwise the book must change. */
      retryable: boolean;
      /** Last-known counts, always presented as out of date. */
      counts?: PrintPageCounts;
    };

/** The PDF's counts do not add up, so none of them are trusted. */
const INCONSISTENT =
  "The PDF's page counts do not add up, so they are not shown. Retry, or open the print layout to make a new PDF.";

/**
 * Counts from one artifact, or undefined when front matter plus chapter
 * pages differs from the total: such counts are never displayed.
 */
export function printPageCounts(
  published: PublishedArtifact,
): PrintPageCounts | undefined {
  const { artifact } = published;
  const chapters = artifact.chapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    start: chapter.start,
    end: chapter.end,
    pages: chapter.end - chapter.start + 1,
  }));
  const counted = chapters.reduce(
    (total, chapter) => total + chapter.pages,
    artifact.frontMatterPages,
  );
  if (
    counted !== artifact.totalPages ||
    chapters.some((chapter) => chapter.pages < 1)
  )
    return undefined;
  return {
    revision: published.source.revision,
    madeAt: published.madeAt,
    totalPages: artifact.totalPages,
    frontMatterPages: artifact.frontMatterPages,
    chapters,
  };
}

/**
 * What progress may say about print pages. Counts come only from the print
 * service's published artifact; one made for older inputs is never current.
 * `revision` is the saved revision whose words progress shows, so pages and
 * words never silently describe different books. `readError` reports that
 * the book or layout could not be read for printing.
 */
export function printPagesState(
  snapshot: PrintSnapshot,
  revision: number | undefined,
  readError?: string,
): PrintPagesState {
  const published = snapshot.current ?? snapshot.previous;
  const counts = published && printPageCounts(published);
  if (published && !counts)
    return { kind: "failed", message: INCONSISTENT, retryable: true };
  const withCounts = counts ? { counts } : {};
  if (readError)
    return {
      kind: "failed",
      message: readError,
      retryable: true,
      ...withCounts,
    };
  const { activity } = snapshot;
  switch (activity.kind) {
    case "failed":
      return {
        kind: "failed",
        message: activity.message,
        retryable: true,
        ...withCounts,
      };
    case "cancelled":
      return {
        kind: "failed",
        message: "Calculating print pages was stopped.",
        retryable: true,
        ...withCounts,
      };
    case "unavailable":
      return {
        kind: "failed",
        message: activity.message,
        retryable: false,
        ...withCounts,
      };
    default:
      break;
  }
  if (!counts) return { kind: "calculating" };
  const matches =
    snapshot.current !== undefined &&
    (revision === undefined || counts.revision === revision);
  return matches
    ? { kind: "current", counts }
    : { kind: "out-of-date", counts };
}
