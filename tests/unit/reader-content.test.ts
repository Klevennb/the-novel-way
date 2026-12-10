import { describe, expect, test } from "vitest";
import {
  isTitleOnly,
  readerBook,
  readingText,
} from "../../src/features/reader";
import { createWritingBook } from "../../src/features/book";
import { richBook, NOW } from "./transfer-fixtures";

const LIVE = "0f1e2d3c-4b5a-4968-8776-000000000001";
const CUT = "0f1e2d3c-4b5a-4968-8776-000000000002";

describe("reader-facing content", () => {
  test("keeps chapters in manuscript order with reader-facing blocks only", () => {
    const { book } = richBook(LIVE, CUT);
    const reader = readerBook(book);
    expect(reader.title).toBe("The Lighthouse");
    expect(reader.chapters.map((chapter) => chapter.title)).toEqual([
      "Arrival",
      "Second",
    ]);
    expect(reader.chapters[0]?.blocks).toEqual([
      {
        id: "h1",
        kind: "heading",
        level: 2,
        runs: [{ text: "Harbour", marks: ["bold"] }],
      },
      {
        id: "p1",
        kind: "paragraph",
        runs: [
          { text: "Rain fell on ", marks: [] },
          { text: "Ålesund’s", marks: ["italic"] },
          { text: " roofs — 雨.", marks: [] },
        ],
      },
      {
        id: "pic-live",
        kind: "picture",
        assetId: LIVE,
        caption: "The old light",
        alt: "A lighthouse on a cliff",
        width: "full",
      },
      { id: "q1", kind: "quotation", runs: [{ text: "Hold", marks: [] }] },
      { id: "sb", kind: "scene-break" },
    ]);
  });

  test("contains no notes, guidance, planning or status data", () => {
    const saved = richBook(LIVE, CUT);
    saved.book.notes.push({
      id: "guidance",
      chapterId: "book-ch2",
      title: "Starting guidance",
      body: "Act II: Explore the new situation",
      anchor: { kind: "chapter" },
    });
    const serialized = JSON.stringify(readerBook(saved.book));
    for (const secret of [
      "Only the author reads this",
      "Check the town",
      "Find a sharper print",
      "Trashed picture note",
      "Starting guidance",
      "Act II",
      "Act I",
      "Revising",
      "Drafting",
      "2500",
      "50000",
      "A. Writer",
      "Map",
      "Cut scene",
      "Gone",
      "mono",
      "picture-placeholder",
      "activity",
    ])
      expect(serialized).not.toContain(secret);
  });

  test("shows omitted pictures as caption-only content and decorative pictures without alt text", () => {
    const saved = richBook(LIVE, CUT);
    const chapter = saved.book.chapter;
    if (!chapter) throw new Error("Fixture chapter missing");
    const omitted = {
      name: "x.png",
      mediaType: "image/png" as const,
      size: 10,
      width: 4,
      height: 3,
      sha256: "a".repeat(64),
    };
    chapter.document.blocks = [
      {
        id: "o1",
        kind: "picture",
        omitted,
        caption: "Low tide",
        alt: "Boats",
        decorative: false,
        width: "small",
      },
      {
        id: "o2",
        kind: "picture",
        omitted,
        caption: "",
        alt: "Unseen",
        decorative: false,
        width: "small",
      },
      {
        id: "d1",
        kind: "picture",
        assetId: LIVE,
        caption: "",
        alt: "kept private when decorative",
        decorative: true,
        width: "medium",
      },
    ];
    const blocks = readerBook(saved.book).chapters[0]?.blocks;
    expect(blocks).toEqual([
      { id: "o1", kind: "caption", caption: "Low tide" },
      {
        id: "d1",
        kind: "picture",
        assetId: LIVE,
        caption: "",
        alt: "",
        width: "medium",
      },
    ]);
    expect(blocks?.map(readingText)).toEqual(["Low tide", ""]);
  });

  test("recognizes title-only chapters and an empty manuscript", () => {
    const book = createWritingBook("UTC", {
      id: (() => {
        let next = 0;
        return () => `id-${++next}`;
      })(),
      now: () => NOW,
    });
    const reader = readerBook(book);
    expect(reader.chapters).toHaveLength(1);
    expect(reader.chapters[0] && isTitleOnly(reader.chapters[0])).toBe(true);
    expect(readerBook({ ...book, chapter: null }).chapters).toEqual([]);
    const { book: rich } = richBook(LIVE, CUT);
    expect(readerBook(rich).chapters.map(isTitleOnly)).toEqual([false, false]);
  });

  test("never changes the book it reads", () => {
    const { book } = richBook(LIVE, CUT);
    const before = JSON.stringify(book);
    const reader = readerBook(book);
    const first = reader.chapters[0]?.blocks[1];
    if (first && "runs" in first)
      first.runs[0] = { text: "changed", marks: [] };
    expect(JSON.stringify(book)).toBe(before);
  });
});
