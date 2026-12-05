import { expect, test } from "vitest";
import {
  createStartingBook,
  orderedChapters,
  manuscriptProjection,
  openWritingBook,
} from "../../src/features/book";
import { countWords } from "../../src/features/manuscript/content";

function ports() {
  let id = 0;
  return { id: () => `starter-${++id}`, now: () => "2026-12-04T12:00:00.000Z" };
}

test("blank beginning creates one empty chapter with editable metadata and no goal", () => {
  const book = createStartingBook(
    {
      title: "  A new story  ",
      author: "  A Writer  ",
      template: "blank",
      goal: null,
    },
    "UTC",
    ports(),
  );
  expect(book.title).toBe("A new story");
  expect(book.author).toBe("A Writer");
  expect(book.goal).toBeNull();
  expect(orderedChapters(book)).toHaveLength(1);
  expect(countWords(book.chapter.document)).toBe(0);
  expect(book.activity).toEqual([]);
  expect(book.groups).toEqual([]);
  expect(openWritingBook({ revision: 0, book }).kind).toBe("editable");
  expect(JSON.stringify(manuscriptProjection(book))).not.toContain("guidance");
});

test.each([
  ["light", 6, 0],
  ["three-act", 9, 3],
] as const)(
  "%s creates ordered empty chapters and private guidance",
  (template, total, groups) => {
    const book = createStartingBook(
      {
        title: "Story",
        author: "",
        template,
        goal: { target: 50000, start: "2026-12-04", end: "2027-01-02" },
      },
      "UTC",
      ports(),
    );
    const chapters = orderedChapters(book);
    expect(chapters).toHaveLength(total);
    expect(new Set(chapters.map((chapter) => chapter.id)).size).toBe(total);
    expect(chapters.map((chapter) => countWords(chapter.document))).toEqual(
      Array(total).fill(0),
    );
    expect(book.notes).toHaveLength(total);
    expect(book.notes.map((note) => note.chapterId)).toEqual(
      chapters.map((chapter) => chapter.id),
    );
    expect(book.notes.every((note) => note.body.length > 40)).toBe(true);
    expect(book.groups).toHaveLength(groups);
    if (groups)
      expect(book.groups.map((group) => group.chapterIds.length)).toEqual([
        3, 3, 3,
      ]);
    expect(book.goal?.target).toBe(50000);
    expect(book.activity).toEqual([]);
    expect(openWritingBook({ revision: 0, book }).kind).toBe("editable");
    expect(manuscriptProjection(book).chapters).toHaveLength(total);
    expect(JSON.stringify(manuscriptProjection(book))).not.toContain(
      book.notes[0]?.body,
    );
  },
);

test("validates goal calendar dates, whole positive targets, and metadata before creating a book", () => {
  const input = {
    title: "Story",
    author: "",
    template: "blank" as const,
    goal: null,
  };
  for (const goal of [
    { target: 0, start: "2026-12-04", end: "2027-01-02" },
    { target: 1.5, start: "2026-12-04", end: "2027-01-02" },
    { target: 50000, start: "2026-02-30", end: "2027-01-02" },
    { target: 50000, start: "2026-12-04", end: "2026-12-03" },
    { target: NaN, start: "", end: "" },
  ])
    expect(() =>
      createStartingBook({ ...input, goal }, "UTC", ports()),
    ).toThrow();
  expect(() =>
    createStartingBook({ ...input, title: "  " }, "UTC", ports()),
  ).toThrow();
  expect(
    createStartingBook(
      { ...input, goal: { target: 1, start: "2026-12-04", end: "2026-12-04" } },
      "UTC",
      ports(),
    ).goal?.target,
  ).toBe(1);
});
