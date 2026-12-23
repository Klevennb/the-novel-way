import { describe, expect, test } from "vitest";
import {
  createWritingBook,
  withCitations,
  withMarkerStyle,
  type WritingBook,
  type WritingChapter,
} from "../../src/features/book";
import type { Citation } from "../../src/features/citations/content";
import {
  positionIn,
  readerBook,
  readingText,
  type ReaderBook,
} from "../../src/features/reader";

const NOW = "2026-12-22T12:00:00.000Z";
const text = (value: string) => ({ text: value, marks: [] });
const source = (id: string, title: string): Citation => ({
  id,
  kind: "website",
  title,
  creators: "Harbour Office",
  publication: "Tide Office",
  published: "1931",
  url: "https://example.org/a-very-long-address/that/keeps/going/and/going",
  details: "Pages 4–9",
});

/**
 * Two chapters: the first cites one source twice around a footnote, the
 * second has a footnote and a reference to a source no longer in the book.
 * A private note and an uncited source must never reach the reader.
 */
function book(): WritingBook {
  let sequence = 0;
  const base = createWritingBook("UTC", {
    id: () => `id-${++sequence}`,
    now: () => NOW,
  });
  const first: WritingChapter = {
    id: "ch1",
    title: "Arrival",
    document: {
      version: 3,
      blocks: [
        {
          id: "p1",
          kind: "paragraph",
          runs: [
            text("The tide"),
            { kind: "citation", id: "r1", citationId: "tables" },
            text(" turned"),
            { kind: "footnote", id: "f1", body: "Harbour log\nSecond line" },
          ],
        },
        {
          id: "p2",
          kind: "quotation",
          runs: [
            text("Again"),
            { kind: "citation", id: "r2", citationId: "tables" },
          ],
        },
      ],
    },
  };
  const second: WritingChapter = {
    id: "ch2",
    title: "Departure",
    document: {
      version: 3,
      blocks: [
        {
          id: "q1",
          kind: "heading",
          level: 2,
          runs: [
            text("Gulls"),
            { kind: "footnote", id: "f2", body: "Counted at dawn" },
            { kind: "citation", id: "r3", citationId: "deleted-source" },
          ],
        },
      ],
    },
  };
  const written: WritingBook = {
    ...base,
    chapter: first,
    remainingChapters: [second],
    notes: [
      {
        id: "n1",
        chapterId: "ch1",
        title: "PRIVATE title",
        body: "PRIVATE body",
        anchor: { kind: "chapter" },
      },
    ],
  };
  return withCitations(written, [
    source("tables", "Tide tables"),
    source("unused", "UNCITED atlas"),
  ]);
}

const markersOf = (reader: ReaderBook, chapter: number) =>
  (reader.chapters[chapter]?.blocks ?? [])
    .flatMap((block) => ("runs" in block ? block.runs : []))
    .flatMap((run) => ("kind" in run ? [run] : []));

describe("reader projection of footnotes and citations", () => {
  test("markers keep the editor's order and restart in each chapter", () => {
    const reader = readerBook(book());
    expect(
      markersOf(reader, 0).map(({ id, number, label }) => [id, number, label]),
    ).toEqual([
      ["r1", 1, "1"],
      ["f1", 2, "2"],
      ["r2", 3, "3"],
    ]);
    expect(markersOf(reader, 1).map(({ id, label }) => [id, label])).toEqual([
      ["f2", "1"],
      ["r3", "2"],
    ]);
  });

  test("symbol style labels markers as the editor does", () => {
    const reader = readerBook(withMarkerStyle(book(), "symbols"));
    expect(markersOf(reader, 0).map(({ label }) => label)).toEqual([
      "*",
      "†",
      "‡",
    ]);
    expect(markersOf(reader, 1).map(({ label }) => label)).toEqual(["*", "†"]);
  });

  test("references carry their cited source's reader-facing details only", () => {
    const reader = readerBook(book());
    const [first, footnote, repeat] = markersOf(reader, 0);
    expect(first).toEqual({
      id: "r1",
      number: 1,
      label: "1",
      kind: "citation",
      citation: source("tables", "Tide tables"),
    });
    expect(repeat).toMatchObject({ kind: "citation", id: "r2" });
    expect(footnote).toEqual({
      id: "f1",
      number: 2,
      label: "2",
      kind: "footnote",
      body: "Harbour log\nSecond line",
    });
    // A reference whose source is gone stays, with no details to show.
    expect(markersOf(reader, 1)[1]).toMatchObject({
      id: "r3",
      kind: "citation",
      citation: null,
    });
  });

  test("private notes and uncited sources never reach the reader", () => {
    const serialized = JSON.stringify(readerBook(book()));
    expect(serialized).not.toMatch(/PRIVATE|UNCITED|unused|deleted-source/);
  });

  test("reading offsets ignore markers, so remembered places stay put", () => {
    const reader = readerBook(book());
    const [paragraph, quotation] = reader.chapters[0]?.blocks ?? [];
    if (!paragraph || !quotation) throw new Error("Missing blocks");
    expect(readingText(paragraph)).toBe("The tide turned");
    expect(readingText(quotation)).toBe("Again");
    expect(positionIn(reader, "ch1", "p1", 99).offset).toBe(
      "The tide turned".length,
    );
  });
});
