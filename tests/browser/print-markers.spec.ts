import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  longChapter,
  paragraph,
  replaceStoredBook,
  revisedBook,
  seedBook,
  withoutChapter,
} from "./reader-fixtures";
import { downloadCurrentPdf, inspectPdf, printStatus } from "./print-fixtures";
import {
  savedWritingBookSchema,
  withCitations,
  withMarkerStyle,
  type SavedWritingBook,
  type WritingChapter,
} from "../../src/features/book";
import type { Citation } from "../../src/features/citations/content";
import type { Block } from "../../src/features/manuscript";

const text = (value: string) => ({ text: value, marks: [] });
const source = (id: string, title: string): Citation => ({
  id,
  kind: "website",
  title,
  creators: "Harbour Office",
  publication: "",
  published: "1931",
  url: "https://example.org/harbour-office/tide-tables/1931",
  details: "",
});

/** A long chapter citing one source twice around a two-line footnote. */
function markedChapter(body = "Harbour log\nSecond line"): WritingChapter {
  const base = longChapter("c1", "Arrival", 30);
  const blocks: Block[] = base.document.blocks.map((block, index) => {
    if (index === 14)
      return {
        id: block.id,
        kind: "paragraph",
        runs: [
          text("The tide turned"),
          { kind: "citation", id: "r1", citationId: "tables" },
          text(" and the boats came in"),
          { kind: "footnote", id: "f1", body },
          text("."),
        ],
      };
    if (index === 17)
      return {
        id: block.id,
        kind: "paragraph",
        runs: [
          text("Again the tables were right"),
          { kind: "citation", id: "r2", citationId: "tables" },
          text("."),
        ],
      };
    return block;
  });
  return { ...base, document: { version: 3, blocks } };
}

/** The marked book, with a private note, an uncited source and a trashed footnote. */
function markedBook(): SavedWritingBook {
  const saved = withoutChapter(
    bookWith(
      [
        markedChapter(),
        {
          ...chapter("cut", "Cut", []),
          // Version 2 is the oldest document that holds footnotes.
          document: {
            version: 2,
            blocks: [
              {
                id: "pc",
                kind: "paragraph",
                runs: [
                  text("Trashed"),
                  { kind: "footnote", id: "f9", body: "TRASHED footnote" },
                ],
              },
            ],
          },
        },
        chapter("c2", "Departure", [paragraph("p2", "The end.")]),
      ],
      (book) => {
        book.notes = [
          {
            id: "n1",
            chapterId: "c1",
            title: "Private",
            body: "PRIVATE note body",
            anchor: { kind: "chapter" },
          },
        ];
      },
    ),
    "cut",
  );
  const book = withCitations(saved.book, [
    source("tables", "Tide tables"),
    source("unused", "UNCITED atlas"),
  ]);
  return savedWritingBookSchema.parse({ revision: saved.revision, book });
}

/** The page each named entry or marker destination is on, from the PDF. */
async function destinationPages(page: Page, bytes: Buffer, names: string[]) {
  return page.evaluate(
    async ({ data, names }) => {
      const readerPath = "/src/features/print/pdf-reader.ts";
      const { openPdf }: typeof import("../../src/features/print/pdf-reader") =
        await import(readerPath);
      const reader = await openPdf(new Uint8Array(data));
      try {
        const pages: Record<string, number> = {};
        for (const name of names) {
          const destination = (await reader.document.getDestination(name)) as
            [{ num: number; gen: number }] | null;
          if (destination)
            pages[name] =
              (await reader.document.getPageIndex(destination[0])) + 1;
        }
        return pages;
      } finally {
        await reader.close();
      }
    },
    { data: [...bytes], names },
  );
}

const name = (kind: "note" | "marker", id: string) =>
  `${kind}:${JSON.stringify(["c1", id])}`;

test("the downloaded PDF prints entries beside their markers and nothing private", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const saved = markedBook();
  await seedBook(page, saved);
  await openBook(page, "print");
  await expect(printStatus(page)).toContainText("PDF ready", {
    timeout: 90_000,
  });
  const { bytes } = await downloadCurrentPdf(page);
  const pdf = await inspectPdf(page, bytes, ["c1", "c2"]);
  const all = pdf.pages.map((item) => item.text).join("\n");
  expect(all).toContain("Harbour log");
  expect(all).toContain("Second line");
  expect(all.split("Tide tables.").length - 1).toBe(2);
  expect(all).toContain("Harbour Office. 1931.");
  for (const secret of ["PRIVATE", "UNCITED", "TRASHED", "Trashed"])
    expect(all).not.toContain(secret);

  const ids = ["r1", "f1", "r2"];
  const pages = await destinationPages(
    page,
    bytes,
    ids.flatMap((id) => [name("note", id), name("marker", id)]),
  );
  for (const id of ids) {
    // The marker's link names its entry; both are on the same page.
    const markerPage = pdf.pages.findIndex((item) =>
      item.links.includes(name("note", id)),
    );
    expect(markerPage, id).toBeGreaterThanOrEqual(0);
    expect(pages[name("note", id)], id).toBe(markerPage + 1);
    expect(pages[name("marker", id)], id).toBe(markerPage + 1);
    expect(pdf.pages[markerPage]?.links, id).toContain(name("marker", id));
  }
  expect(pdf.pages[(pages[name("note", "f1")] ?? 1) - 1]?.text).toMatch(
    /2 Harbour log Second line/,
  );

  // A newer saved footnote text and marker style replace the PDF.
  const revised = revisedBook(saved, [
    markedChapter("Harbour log, revised"),
    chapter("c2", "Departure", [paragraph("p2", "The end.")]),
  ]);
  await replaceStoredBook(
    page,
    savedWritingBookSchema.parse({
      ...revised,
      book: withMarkerStyle(revised.book, "symbols"),
    }),
  );
  await expect(page.locator(".print-book")).toContainText(
    `saved revision ${revised.revision}`,
    { timeout: 30_000 },
  );
  await expect(printStatus(page)).toContainText("PDF ready", {
    timeout: 90_000,
  });
  const next = await downloadCurrentPdf(page);
  const nextText = (await inspectPdf(page, next.bytes, ["c1", "c2"])).pages
    .map((item) => item.text)
    .join("\n");
  expect(nextText).toContain("Harbour log, revised");
  expect(nextText).toMatch(/† Harbour log, revised/);
  expect(nextText).not.toContain("Second line");
});

test("fixed pages follow a marker to its entry and back with the keyboard", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await seedBook(page, markedBook());
  await openBook(page, "reader");
  await page.getByRole("button", { name: "Fixed pages", exact: true }).click();
  await expect(page.locator(".fixed-pdf")).toHaveAttribute(
    "data-artifact-key",
    /.+/,
    { timeout: 90_000 },
  );
  const link = (dest: string) =>
    page.locator(
      `.fixed-pdf .annotationLayer a[href="#${encodeURIComponent(dest)}"]`,
    );
  const status = page.locator(".fixed-reader [role=status]");
  const pageOf = (dest: string) =>
    link(dest).evaluate(
      (element) => element.closest<HTMLElement>(".page")?.dataset.pageNumber,
    );
  const markerLink = link(name("note", "f1"));
  await expect(markerLink).toHaveCount(1);
  const markerPage = await pageOf(name("note", "f1"));
  expect(await pageOf(name("marker", "f1"))).toBe(markerPage);
  await expect(status).toContainText("Page 1 of");

  // Enter on the marker opens its entry at the foot of the marker's page.
  const scroller = page.locator(".fixed-pdf");
  const scrollTop = () => scroller.evaluate((element) => element.scrollTop);
  // The status names the most visible page, which after the jump can be the
  // next one, so the entry's own position is checked instead.
  const fromTop = (target: ReturnType<typeof link>) =>
    target.evaluate((element) => {
      const box = element.closest(".fixed-pdf")?.getBoundingClientRect();
      return element.getBoundingClientRect().top - (box?.top ?? 0);
    });
  await markerLink.focus();
  await page.keyboard.press("Enter");
  const backLink = link(name("marker", "f1"));
  await expect.poll(() => fromTop(backLink)).toBeLessThan(4);
  expect(await fromTop(backLink)).toBeGreaterThan(-4);
  await expect(backLink).toBeInViewport();
  const atEntry = await scrollTop();

  // Enter on the entry's label returns to the marker, above the entry.
  await backLink.focus();
  await page.keyboard.press("Enter");
  await expect.poll(scrollTop).toBeLessThan(atEntry);
  await expect(markerLink).toBeInViewport();

  // The repeated citation's entry returns to its own occurrence.
  const repeated = link(name("note", "r2"));
  await repeated.focus();
  await page.keyboard.press("Enter");
  await expect(link(name("marker", "r2"))).toBeInViewport();
  await link(name("marker", "r2")).focus();
  await page.keyboard.press("Enter");
  await expect(repeated).toBeInViewport();
});
