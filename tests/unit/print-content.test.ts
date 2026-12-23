import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  buildPrintInput,
  MissingPrintPictureError,
  printInputSchema,
  printKey,
  PRINT_FONT_VERSION,
  type PrintInput,
  type PrintPicture,
} from "../../src/features/print/print-input";
import {
  printManuscript,
  printPictureIds,
  type PrintManuscript,
} from "../../src/features/print/print-content";
import {
  chapterRanges,
  pageCount,
  PageRangeError,
} from "../../src/features/print/artifact";
import { defaultPrintLayout } from "../../src/features/print/print-layout";
import { createWritingBook } from "../../src/features/book";
import { richBook, NOW } from "./transfer-fixtures";

const LIVE = "0f1e2d3c-4b5a-4968-8776-000000000001";
const CUT = "0f1e2d3c-4b5a-4968-8776-000000000002";
const picture = (id = LIVE, sha = "a"): PrintPicture => ({
  id,
  mediaType: "image/jpeg",
  width: 40,
  height: 30,
  sha256: sha.repeat(64),
  bytes: new Uint8Array([0xff, 0xd8, 0xff, 1]),
});
function manuscript(): PrintManuscript {
  const result = printManuscript(richBook(LIVE, CUT).book);
  if (!result) throw new Error("Fixture has chapters");
  return result;
}
const input = (overrides: Partial<PrintInput> = {}): PrintInput =>
  buildPrintInput(
    overrides.manuscript ?? manuscript(),
    new Map([[LIVE, overrides.pictures?.[0] ?? picture()]]),
    overrides.layout ?? defaultPrintLayout,
  );

describe("printable manuscript", () => {
  test("keeps every active chapter in order with reader-facing blocks only", () => {
    const printed = manuscript();
    expect(printed.title).toBe("The Lighthouse");
    expect(printed.chapters.map((chapter) => chapter.title)).toEqual([
      "Arrival",
      "Second",
    ]);
    expect(printed.chapters[0]?.blocks).toEqual([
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
        width: "full",
      },
      { id: "q1", kind: "quotation", runs: [{ text: "Hold", marks: [] }] },
      { id: "sb", kind: "scene-break" },
    ]);
    expect(printPictureIds(printed)).toEqual([LIVE]);
  });

  test("contains no notes, alt text, guidance, planning, status or trash", () => {
    const saved = richBook(LIVE, CUT);
    saved.book.notes.push({
      id: "guidance",
      chapterId: "book-ch2",
      title: "Starting guidance",
      body: "Act II: Explore the new situation",
      anchor: { kind: "chapter" },
    });
    const serialized = JSON.stringify(printManuscript(saved.book));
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
      "A lighthouse on a cliff",
      "Map",
      "Cut scene",
      "Gone",
      CUT,
      "mono",
      "placeholder",
      "activity",
      "decorative",
    ])
      expect(serialized).not.toContain(secret);
  });

  test("prints captions of omitted pictures and drops uncaptioned ones", () => {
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
      { id: "ph", kind: "picture-placeholder", description: "Later" },
    ];
    const printed = printManuscript(saved.book);
    expect(printed?.chapters[0]?.blocks).toEqual([
      { id: "o1", kind: "caption", caption: "Low tide" },
    ]);
    expect(printed && printPictureIds(printed)).toEqual([]);
  });

  test("includes title-only chapters, names untitled ones and refuses an empty manuscript", () => {
    let next = 0;
    const book = createWritingBook("UTC", {
      id: () => `id-${++next}`,
      now: () => NOW,
    });
    book.title = "  ";
    const chapter = book.chapter;
    if (!chapter) throw new Error("A new book has a chapter");
    chapter.title = "";
    const printed = printManuscript(book);
    expect(printed?.title).toBe("Untitled book");
    expect(printed?.chapters).toEqual([
      {
        id: chapter.id,
        title: "Untitled chapter 1",
        blocks: expect.any(Array),
        notes: [],
      },
    ]);
    expect(printManuscript({ ...book, chapter: null })).toBeUndefined();
  });

  test("never changes the book it reads", () => {
    const { book } = richBook(LIVE, CUT);
    const before = JSON.stringify(book);
    const printed = printManuscript(book);
    const block = printed?.chapters[0]?.blocks[1];
    if (block && "runs" in block) block.runs[0] = { text: "x", marks: [] };
    expect(JSON.stringify(book)).toBe(before);
  });
});

describe("print input and key", () => {
  test("requires every printed picture and carries only those", () => {
    expect(() =>
      buildPrintInput(manuscript(), new Map(), defaultPrintLayout),
    ).toThrow(MissingPrintPictureError);
    try {
      buildPrintInput(manuscript(), new Map(), defaultPrintLayout);
    } catch (error) {
      expect(String(error)).toContain("“Arrival”");
    }
    const built = buildPrintInput(
      manuscript(),
      new Map([
        [LIVE, picture()],
        [CUT, picture(CUT)],
      ]),
      defaultPrintLayout,
    );
    expect(built.pictures.map((item) => item.id)).toEqual([LIVE]);
  });

  test("refuses author-only fields and unmatched pictures at the boundary", () => {
    const valid = input();
    expect(printInputSchema.safeParse({ ...valid, notes: [] }).success).toBe(
      false,
    );
    const withAlt = structuredClone(valid);
    const block = withAlt.manuscript.chapters[0]?.blocks[2];
    if (block) Object.assign(block, { alt: "private" });
    expect(printInputSchema.safeParse(withAlt).success).toBe(false);
    expect(
      printInputSchema.safeParse({
        ...valid,
        pictures: [...valid.pictures, picture(CUT)],
      }).success,
    ).toBe(false);
  });

  test("changes with every input that can change the PDF, and only those", async () => {
    const base = await printKey(input());
    expect(await printKey(input())).toBe(base);
    const variants: PrintInput[] = [
      input({ layout: { ...defaultPrintLayout, trim: "a5" } }),
      input({ layout: { ...defaultPrintLayout, font: "sans" } }),
      input({ layout: { ...defaultPrintLayout, fontSize: 12 } }),
      input({ layout: { ...defaultPrintLayout, indent: 0 } }),
      input({
        layout: {
          ...defaultPrintLayout,
          pictureWidths: { small: 30, medium: 65 },
        },
      }),
      input({
        layout: {
          ...defaultPrintLayout,
          frontMatter: { titlePage: true, contents: false },
        },
      }),
      input({
        layout: {
          ...defaultPrintLayout,
          frontMatter: { titlePage: false, contents: true },
        },
      }),
      input({ pictures: [picture(LIVE, "b")] }),
      input({ pictures: [{ ...picture(), width: 41 }] }),
    ];
    const retitled = manuscript();
    retitled.title = "Another";
    variants.push(input({ manuscript: retitled }));
    const edited = manuscript();
    const first = edited.chapters[1]?.blocks[0];
    if (first && "runs" in first) first.runs[0] = { text: "Mor", marks: [] };
    variants.push(input({ manuscript: edited }));
    const keys = await Promise.all(variants.map(printKey));
    expect(new Set([base, ...keys]).size).toBe(keys.length + 1);
  });

  test("names the bundled font packages it was made with", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(PRINT_FONT_VERSION).toBe(
      `noto-serif@${pkg.dependencies["@fontsource/noto-serif"]}+noto-sans@${pkg.dependencies["@fontsource/noto-sans"]}+liberation-sans@pdfjs-dist@${pkg.dependencies["pdfjs-dist"]}`,
    );
  });
});

describe("chapter page ranges", () => {
  test("make front matter plus chapter pages equal the total", () => {
    const ranges = chapterRanges(
      [
        { id: "a", title: "A", start: 3 },
        { id: "b", title: "B", start: 4 },
        { id: "c", title: "C", start: 9 },
      ],
      12,
    );
    expect(ranges.frontMatterPages).toBe(2);
    expect(ranges.chapters).toEqual([
      { id: "a", title: "A", start: 3, end: 3 },
      { id: "b", title: "B", start: 4, end: 8 },
      { id: "c", title: "C", start: 9, end: 12 },
    ]);
    expect(
      ranges.chapters.reduce((sum, chapter) => sum + pageCount(chapter), 2),
    ).toBe(12);
  });

  test("refuse ranges a valid artifact cannot have", () => {
    const one = (start: number) => [{ id: "a", title: "A", start }];
    expect(() => chapterRanges([], 3)).toThrow(PageRangeError);
    expect(() => chapterRanges(one(1), 0)).toThrow(PageRangeError);
    expect(() => chapterRanges(one(0), 3)).toThrow(PageRangeError);
    expect(() => chapterRanges(one(4), 3)).toThrow(/new page/);
    expect(() =>
      chapterRanges(
        [
          { id: "a", title: "A", start: 2 },
          { id: "b", title: "B", start: 2 },
        ],
        3,
      ),
    ).toThrow(/new page/);
  });
});
