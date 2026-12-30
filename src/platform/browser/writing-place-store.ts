import type { WritingPlace, WritingPlaces } from "../../features/book";

const PREFIX = "the-novel-way:writing-place:";

/** Firefox throws XPCOM exceptions, not Errors, from a closing page. */
const errorName = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "name" in error &&
  typeof error.name === "string"
    ? error.name
    : "Unknown error";

const report = (action: string, error: unknown) =>
  console.warn(`Could not ${action} your place in the book`, errorName(error));

/**
 * Places live in local storage: small, per device, and written
 * synchronously, so saving one while a page closes still completes.
 */
export const browserWritingPlaces: WritingPlaces = {
  load(bookId) {
    try {
      const raw = localStorage.getItem(PREFIX + bookId);
      return raw === null ? undefined : (JSON.parse(raw) as unknown);
    } catch (error) {
      report("read", error);
      return undefined;
    }
  },
  save(bookId, place: WritingPlace) {
    try {
      localStorage.setItem(PREFIX + bookId, JSON.stringify(place));
    } catch (error) {
      report("remember", error);
    }
  },
};
