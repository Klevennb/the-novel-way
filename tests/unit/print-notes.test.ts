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
  printManuscript,
  printManuscriptSchema,
  type PrintManuscript,
} from "../../src/features/print/print-content";
import {
  citationParagraph,
  footnoteParagraphs,
  MissingCitationError,
} from "../../src/features/print/print-notes";
import {
  buildPrintInput,
  printKey,
} from "../../src/features/print/print-input";
import { defaultPrintLayout } from "../../src/features/print/print-layout";

const NOW = "2026-12-22T12:00:00.000Z";
const text = (value: string) => ({ text: value, marks: [] });
const source = (id: string, title: string): Citation => ({
  id,
  kind: "book",
  title,
  creators: "Harbour Office",
  publication: "Port Press",
  published: "1931",
  url: "https://example.org/tide-tables",
  details: "Pages 4–9",
});

function chapter(
  id: string,
  title: string,
  runs: WritingChapter["document"]["blocks"],
): WritingChapter {
  return { id, title, document: { version: 3, blocks: runs } };
}

/**
 * Two live chapters and a trashed one. The first cites one source twice
 * around a footnote; the second numbers its own markers. A private note,
 * an uncited source and the trashed chapter's footnote never print.
 */
function book(): WritingBook {
  let sequence = 0;
  const base = createWritingBook("UTC", {
    id: () => `id-${++sequence}`,
    now: () => NOW,
  });
  const first = chapter("ch1", "Arrival", [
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
      id: "h1",
      kind: "heading",
      level: 2,
      runs: [
        text("Again"),
        { kind: "citation", id: "r2", citationId: "tables" },
      ],
    },
  ]);
  const second = chapter("ch2", "Departure", [
    {
      id: "q1",
      kind: "quotation",
      runs: [text("Gulls"), { kind: "footnote", id: "f2", body: "Counted" }],
    },
  ]);
  const trashed = chapter("ch3", "Cut", [
    {
      id: "t1",
      kind: "paragraph",
      runs: [
        text("Gone"),
        { kind: "footnote", id: "f3", body: "TRASHED footnote" },
      ],
    },
  ]);
  const written: WritingBook = {
    ...base,
    chapter: first,
    remainingChapters: [second],
    trash: [{ chapter: trashed, index: 2, groupId: null, removedAt: NOW }],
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

function printed(from: WritingBook): PrintManuscript {
  const result = printManuscript(from);
  if (!result) throw new Error("The fixture has chapters");
  return result;
}

const labels = (manuscript: PrintManuscript) =>
  manuscript.chapters.map((item) =>
    (item.notes ?? []).map((note) => [note.id, note.label]),
  );

describe("footnotes and citations in print", () => {
  test("markers keep their places and each chapter numbers its own", () => {
    const manuscript = printed(book());
    expect(manuscript.chapters[0]?.blocks[0]).toEqual({
      id: "p1",
      kind: "paragraph",
      runs: [
        text("The tide"),
        { marker: "r1" },
        text(" turned"),
        { marker: "f1" },
      ],
    });
    expect(labels(manuscript)).toEqual([
      [
        ["r1", "1"],
        ["f1", "2"],
        ["r2", "3"],
      ],
      [["f2", "1"]],
    ]);
    expect(labels(printed(withMarkerStyle(book(), "symbols")))).toEqual([
      [
        ["r1", "*"],
        ["f1", "†"],
        ["r2", "‡"],
      ],
      [["f2", "*"]],
    ]);
  });

  test("each occurrence prints its own entry with the footnote or source text", () => {
    const notes = printed(book()).chapters[0]?.notes ?? [];
    expect(notes.map((note) => [note.kind, note.paragraphs])).toEqual([
      ["citation", [citationParagraph(source("tables", "Tide tables"))]],
      ["footnote", [[text("Harbour log")], [text("Second line")]]],
      ["citation", [citationParagraph(source("tables", "Tide tables"))]],
    ]);
  });

  test("private notes, uncited sources and trashed chapters never print", () => {
    const json = JSON.stringify(printed(book()));
    expect(json).toContain("Tide tables");
    expect(json).not.toContain("PRIVATE");
    expect(json).not.toContain("UNCITED");
    expect(json).not.toContain("TRASHED");
    expect(json).not.toContain("Cut");
  });

  test("a reference whose source is gone stops printing with a way forward", () => {
    const missing = withCitations(book(), [source("unused", "UNCITED atlas")]);
    expect(() => printManuscript(missing)).toThrow(MissingCitationError);
    expect(() => printManuscript(missing)).toThrow(
      "A citation in “Arrival” refers to a source that is no longer among the book's citations, so no PDF was made.",
    );
  });

  test("source details read as one entry without doubled punctuation", () => {
    expect(
      citationParagraph({
        ...source("s", "Tide tables, revised."),
        published: "",
        details: "Volume 3.",
      }),
    ).toEqual([
      { text: "Tide tables, revised.", marks: ["italic"] },
      text(" Harbour Office."),
      text(" Port Press."),
      text(" Volume 3."),
      text(" https://example.org/tide-tables"),
    ]);
    expect(footnoteParagraphs("One\n\n  \nTwo")).toEqual([
      [text("One")],
      [text("Two")],
    ]);
  });

  test("an entry for every marker, in order, is required", () => {
    const manuscript = printed(book());
    const first = manuscript.chapters[0];
    if (!first?.notes) throw new Error("Fixture notes missing");
    const reversed = {
      ...manuscript,
      chapters: [{ ...first, notes: [...first.notes].reverse() }],
    };
    expect(printManuscriptSchema.safeParse(reversed).success).toBe(false);
    const missing = {
      ...manuscript,
      chapters: [{ ...first, notes: first.notes.slice(1) }],
    };
    expect(printManuscriptSchema.safeParse(missing).success).toBe(false);
    expect(printManuscriptSchema.safeParse(manuscript).success).toBe(true);
  });

  test("changing footnote text, cited details or the marker style makes a new PDF", async () => {
    const key = (from: WritingBook) =>
      printKey(buildPrintInput(printed(from), new Map(), defaultPrintLayout));
    const original = await key(book());
    const edited = book();
    const quotation = edited.remainingChapters[0]?.document.blocks[0];
    if (quotation && "runs" in quotation)
      quotation.runs[1] = { kind: "footnote", id: "f2", body: "Recounted" };
    const keys = await Promise.all([
      key(edited),
      key(withCitations(book(), [source("tables", "Tide tables, 2nd ed.")])),
      key(withMarkerStyle(book(), "symbols")),
    ]);
    expect(new Set([original, ...keys]).size).toBe(4);
    expect(await key(book())).toBe(original);
  });
});
