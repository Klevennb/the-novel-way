import {
  editWritingBook,
  editWritingDocument,
} from "../../src/features/book/writing-book";
import { expect, test } from "vitest";
import {
  createWritingBook,
  changeChapters,
  type WritingBook,
} from "../../src/features/book";
import {
  progressSummary,
  growthLabel,
  signedWords,
} from "../../src/features/progress";

let sequence = 0;
const ports = {
  id: () => `progress-${++sequence}`,
  now: () => "2026-12-11T05:59:59.000Z",
};
test("800 words added then 300 deleted yields +500, with structural adjustments kept separate", () => {
  const initial = createWritingBook("America/Chicago", ports);
  const chapterId = initial.chapter.id;
  let book: WritingBook = initial;
  book = editWritingBook(book, "word ".repeat(800), ports);
  book = editWritingBook(book, "word ".repeat(500), ports);
  const summary = progressSummary(book, "2026-12-11T05:59:59.000Z");
  expect(summary.totalWords).toBe(500);
  expect(summary.today).toBe("2026-12-10");
  expect(summary.todayGrowth).toBe(500);
  expect(summary.daily).toEqual([
    { date: "2026-12-10", writing: 500, adjustments: 0, net: 500 },
  ]);
  const removed = changeChapters(
    book,
    { kind: "remove", id: chapterId },
    ports,
  );
  const cut = progressSummary(removed, ports.now());
  expect(cut.totalWords).toBe(0);
  expect(cut.daily).toEqual([
    { date: "2026-12-10", writing: 500, adjustments: -500, net: 0 },
  ]);
  expect(cut.history.at(-1)).toMatchObject({
    chapterId: chapterId,
    kind: "chapter-removed",
    net: -500,
  });
  expect(cut.history.reduce((sum, row) => sum + row.net, 0)).toBe(
    cut.totalWords,
  );
});

test("counts only manuscript prose and captions, with chapter status and optional targets", () => {
  const initial = createWritingBook("UTC", ports);
  const book = editWritingDocument(
    initial,
    {
      version: 1,
      blocks: [
        {
          id: "p",
          kind: "paragraph",
          runs: [{ text: "Two words", marks: ["bold"] }],
        },
        {
          id: "h",
          kind: "heading",
          level: 1,
          runs: [{ text: "Inside heading", marks: [] }],
        },
        {
          id: "q",
          kind: "quotation",
          runs: [{ text: "Quoted words", marks: [] }],
        },
        {
          id: "picture",
          kind: "picture",
          assetId: "7a1e2d3c-4b5a-4968-8776-000000000001",
          caption: "Picture caption",
          alt: "Private alt description",
          decorative: false,
          width: "full",
        },
        {
          id: "placeholder",
          kind: "picture-placeholder",
          description: "Excluded placeholder description",
        },
        { id: "break", kind: "scene-break" },
      ],
    },
    ports,
  );
  if (!book.chapter) throw new Error("Fixture chapter missing");
  book.title = "Excluded book title";
  book.chapter.title = "Excluded chapter title";
  book.chapter.status = "Revising";
  book.chapter.wordTarget = 100;
  const summary = progressSummary(book, ports.now());
  expect(summary.totalWords).toBe(8);
  expect(summary.chapters).toEqual([
    {
      id: initial.chapter.id,
      title: "Excluded chapter title",
      words: 8,
      status: "Revising",
      target: 100,
    },
  ]);
});
test("an empty book has no invented history and zero growth after the reporting day changes", () => {
  const initial = createWritingBook("America/Chicago", ports);
  expect(progressSummary(initial, ports.now())).toMatchObject({
    totalWords: 0,
    todayGrowth: 0,
    daily: [],
    history: [],
    chapters: [{ status: "Not started", target: null }],
  });
  const edited = editWritingBook(initial, "One two", ports);
  expect(progressSummary(edited, "2026-12-11T06:00:00.000Z")).toMatchObject({
    today: "2026-12-11",
    todayGrowth: 0,
    totalWords: 2,
  });
  expect(growthLabel("writing")).toBe("Text changes (net)");
  expect(growthLabel("chapter-removed")).toContain("structural adjustment");
  expect(growthLabel("chapter-restored")).toContain("structural adjustment");
  expect([signedWords(500), signedWords(-300), signedWords(0)]).toEqual([
    "+500",
    "-300",
    "0",
  ]);
});

test("moving text between chapters, metadata edits, formatting and undo/redo add no extra book growth", () => {
  let now = "2026-12-08T12:00:00.000Z";
  const clock = { id: ports.id, now: () => now };
  let book: WritingBook = createWritingBook("UTC", clock);
  const first = book.chapter;
  if (!first) throw new Error("Missing chapter");
  book = editWritingBook(book, "One two three", clock, first.id);
  book = changeChapters(book, { kind: "create", title: "Second" }, clock);
  const second = book.remainingChapters[0];
  if (!second) throw new Error("Missing second chapter");
  now = "2026-12-09T12:00:00.000Z";
  book = editWritingBook(book, "", clock, first.id);
  book = editWritingBook(book, "One two three", clock, second.id);
  book = editWritingBook(book, "", clock, second.id); // undo paste
  book = editWritingBook(book, "One two three", clock, second.id); // redo paste
  book = editWritingDocument(
    book,
    {
      version: 1,
      blocks: [
        {
          id: "formatted",
          kind: "paragraph",
          runs: [{ text: "One two three", marks: ["italic"] }],
        },
      ],
    },
    clock,
    second.id,
  );
  book = changeChapters(
    book,
    {
      kind: "update",
      id: first.id,
      title: "Renamed",
      status: "Complete",
      wordTarget: 1,
    },
    clock,
  );
  book = changeChapters(
    book,
    { kind: "move", id: second.id, direction: "up" },
    clock,
  );
  const summary = progressSummary(book, now);
  expect(summary.daily).toEqual([
    { date: "2026-12-08", writing: 3, adjustments: 0, net: 3 },
    { date: "2026-12-09", writing: 0, adjustments: 0, net: 0 },
  ]);
  expect(summary.totalWords).toBe(3);
  for (const chapter of summary.chapters)
    expect(
      summary.history
        .filter((row) => row.chapterId === chapter.id)
        .reduce((sum, row) => sum + row.net, 0),
    ).toBe(chapter.words);
  expect(
    summary.history
      .filter((row) => row.date === "2026-12-09")
      .map((row) => row.net),
  ).toEqual([-3, 3]);
});

test("removal and restoration on later days retain negative values and chapter identity after renaming", () => {
  let now = "2026-12-08T12:00:00.000Z";
  const clock = { id: ports.id, now: () => now };
  const initial = createWritingBook("UTC", clock);
  let book = editWritingBook(initial, "One two three", clock);
  const id = initial.chapter.id;
  now = "2026-12-09T12:00:00.000Z";
  book = changeChapters(book, { kind: "remove", id }, clock);
  expect(progressSummary(book, now).todayGrowth).toBe(-3);
  now = "2026-12-10T12:00:00.000Z";
  book = changeChapters(book, { kind: "restore", id }, clock);
  const originalTitle = initial.chapter.title;
  book = changeChapters(
    book,
    {
      kind: "update",
      id,
      title: "New name",
      status: "Drafting",
      wordTarget: null,
    },
    clock,
  );
  const summary = progressSummary(book, now);
  expect(summary.totalWords).toBe(3);
  expect(summary.todayGrowth).toBe(3);
  expect(summary.history.map((row) => [row.kind, row.title, row.net])).toEqual([
    ["writing", originalTitle, 3],
    ["chapter-removed", originalTitle, -3],
    ["chapter-restored", originalTitle, 3],
  ]);
  expect(summary.chapters[0]?.title).toBe("New name");
});
