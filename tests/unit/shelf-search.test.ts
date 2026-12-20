import { describe, expect, test } from "vitest";
import {
  filterShelf,
  foldSearchText,
  searchAnnouncement,
  shelfTitle,
  type CatalogSummary,
  type ShelfItem,
} from "../../src/features/library";

const summary = (
  title: string,
  author = "",
  overrides: Partial<CatalogSummary> = {},
): CatalogSummary => ({
  revision: 1,
  bookId: "book-" + title,
  title,
  author,
  words: 0,
  target: null,
  editedAt: null,
  ...overrides,
});
const item = (id: string, value: CatalogSummary | null): ShelfItem => ({
  id,
  summary: value,
  lastOpenedAt: null,
});

// Already in most-recently-opened order, as the library adapter returns it.
const shelf = [
  item("river", summary("River Song", "Ada Lane")),
  item("broken", null),
  item("mountain", summary("Mountain", "Riverside Press")),
  item("untitled", summary("   ", "Kim")),
  item("harbor", summary("Harbor", "ada  LOVELACE")),
];
const ids = (items: ShelfItem[]) => items.map((entry) => entry.id);

describe("bookshelf search", () => {
  test("an empty or blank query keeps every card in order, including unavailable entries", () => {
    expect(ids(filterShelf(shelf, ""))).toEqual(ids(shelf));
    expect(ids(filterShelf(shelf, "  \t "))).toEqual(ids(shelf));
  });

  test("matches titles and authors case-insensitively, preserving recency order", () => {
    expect(ids(filterShelf(shelf, "RIVER"))).toEqual(["river", "mountain"]);
    expect(ids(filterShelf(shelf, "ada"))).toEqual(["river", "harbor"]);
    expect(ids(filterShelf(shelf, "mountain"))).toEqual(["mountain"]);
  });

  test("ignores surrounding and repeated whitespace", () => {
    expect(ids(filterShelf(shelf, "  ada   lovelace "))).toEqual(["harbor"]);
    expect(ids(filterShelf(shelf, "river song"))).toEqual(["river"]);
  });

  test("matches the displayed fallback title of an untitled novel", () => {
    expect(shelfTitle(summary("  "))).toBe("Untitled novel");
    expect(ids(filterShelf(shelf, "untitled"))).toEqual(["untitled"]);
  });

  test("folds compatibility forms but keeps accents significant", () => {
    expect(foldSearchText("ＲＩＶＥＲ")).toBe("river");
    const accented = [item("e", summary("Éloïse"))];
    expect(ids(filterShelf(accented, "éLOÏSE"))).toEqual(["e"]);
    expect(filterShelf(accented, "eloise")).toEqual([]);
  });

  test("returns no cards when nothing matches and never mutates the input", () => {
    const before = structuredClone(shelf);
    expect(filterShelf(shelf, "zebra")).toEqual([]);
    expect(shelf).toEqual(before);
  });

  test("announces counts for matches, no matches and a cleared query", () => {
    expect(searchAnnouncement("river", 2, 5)).toBe("2 novels match “river”.");
    expect(searchAnnouncement(" Ada ", 1, 5)).toBe("1 novel matches “Ada”.");
    expect(searchAnnouncement("zebra", 0, 5)).toBe("No novels match “zebra”.");
    expect(searchAnnouncement("", 5, 5)).toBe("Showing all 5 novels");
    expect(searchAnnouncement("", 1, 1)).toBe("Showing 1 novel");
    expect(searchAnnouncement("", 0, 0)).toBe("");
  });
});
