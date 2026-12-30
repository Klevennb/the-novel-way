import { reportingDate, type WritingBook } from "./writing-book";

/** Used when a title has nothing left that a file name can hold. */
const FALLBACK_TITLE = "the-novel-way";
/** Long titles are cut, in whole characters, to keep paths workable. */
const MAX_TITLE_CHARACTERS = 80;

export type BookFileKind = "backup" | "recovery" | "saved version";

/**
 * The title as a file name: characters Windows, macOS or Linux refuse
 * become spaces, and leading or trailing dots and spaces go, since some
 * systems hide or drop them.
 */
export function fileTitle(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(cleaned)
    .slice(0, MAX_TITLE_CHARACTERS)
    .join("")
    .replace(/^[\s.]+|[\s.]+$/g, "");
}

/**
 * The book's writing day, as progress counts it. Stored time zones are
 * validated on load, so a failure here means an unexpected runtime; the
 * download must still go ahead, so the UTC date stands in.
 */
function fileDay(now: string, timeZone: string): string {
  try {
    return reportingDate(now, timeZone);
  } catch (error) {
    console.warn("Could not date the download in the book's time zone", error);
    return now.slice(0, 10);
  }
}

/**
 * A download name the author can recognize later, such as
 * `Harbour Story 2026-12-30.novelway` or
 * `Harbour Story 2026-12-30 recovery.json`.
 */
export function bookFileName(
  book: Pick<WritingBook, "title" | "reportingTimeZone">,
  now: string,
  kind: BookFileKind,
): string {
  const name = `${fileTitle(book.title) || FALLBACK_TITLE} ${fileDay(now, book.reportingTimeZone)}`;
  return kind === "backup" ? `${name}.novelway` : `${name} ${kind}.json`;
}
