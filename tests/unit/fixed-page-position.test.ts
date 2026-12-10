import {
  chapterDestination,
  blockDestination,
} from "../../src/features/print/content";
import { expect, test } from "vitest";
import {
  pageForPosition,
  positionForPage,
} from "../../src/features/reader/fixed-page-position";
import { positionIn } from "../../src/features/reader/reading-position";
import type { ReaderBook, ReaderChapter } from "../../src/features/reader";
const paragraph = (id: string) => ({
  id,
  kind: "paragraph" as const,
  runs: [{ text: "Passage", marks: [] }],
});
const first: ReaderChapter = {
  id: "c1",
  title: "First",
  blocks: [paragraph("a"), paragraph("b"), paragraph("c")],
};
const last: ReaderChapter = { id: "c2", title: "Empty", blocks: [] };
const book: ReaderBook = { title: "Book", chapters: [first, last] };
const pages = new Map([
  [chapterDestination("c1"), 3],
  [blockDestination("c1", "a"), 3],
  [blockDestination("c1", "b"), 4],
  [blockDestination("c1", "c"), 4],
  [chapterDestination("c2"), 6],
]);
test("page reading records the first passage or continuing block and skips front matter", () => {
  expect(positionForPage(book, 1, pages)).toBeNull();
  expect(positionForPage(book, 4, pages)).toEqual(positionIn(book, "c1", "b"));
  expect(positionForPage(book, 5, pages)).toEqual(positionIn(book, "c1", "c"));
  expect(positionForPage(book, 6, pages)).toEqual(positionIn(book, "c2", null));
});
test("new typography maps semantic identity to new pages, with deleted content fallback", () => {
  const place = positionIn(book, "c1", "b", 3);
  expect(
    pageForPosition(
      book,
      place,
      new Map([...pages, [blockDestination("c1", "b"), 8]]),
    ),
  ).toBe(8);
  const changed = {
    ...book,
    chapters: [{ ...first, blocks: [paragraph("a"), paragraph("c")] }, last],
  };
  expect(pageForPosition(changed, place, pages)).toBe(4);
  expect(pageForPosition({ ...book, chapters: [last] }, place, pages)).toBe(6);
  expect(
    pageForPosition(book, place, new Map([[chapterDestination("c1"), 3]])),
  ).toBe(3);
  expect(pageForPosition(book, null, new Map())).toBe(1);
  expect(pageForPosition({ title: "Empty", chapters: [] }, place, pages)).toBe(
    1,
  );
});

test("duplicate block IDs remain scoped to their chapter", () => {
  const duplicated = {
    ...book,
    chapters: [first, { ...last, blocks: [paragraph("a")] }],
  };
  const destinations = new Map([...pages, [blockDestination("c2", "a"), 6]]);
  expect(
    pageForPosition(
      duplicated,
      positionIn(duplicated, "c1", "a"),
      destinations,
    ),
  ).toBe(3);
  expect(
    pageForPosition(
      duplicated,
      positionIn(duplicated, "c2", "a"),
      destinations,
    ),
  ).toBe(6);
});
