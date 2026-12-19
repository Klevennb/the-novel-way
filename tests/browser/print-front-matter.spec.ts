import { openBook } from "./book-navigation";
import { writeFile } from "node:fs/promises";
import type { Page, TestInfo } from "@playwright/test";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  longChapter,
  paragraph,
  seedBook,
  storedBook,
} from "./reader-fixtures";
import {
  downloadCurrentPdf,
  inspectPdf,
  pdfSource,
  printStatus,
  rangeRows,
  renderPdfPage,
  type PdfFacts,
} from "./print-fixtures";

/** The default 6 × 9 in layout: 0.75 in margins, 11 pt text. */
const PAGE = { width: 432, margin: 54, fontSize: 11 };
const TEXT_RIGHT = PAGE.width - PAGE.margin;
/** The contents number column (`CONTENTS_NUMBER_EMS`). */
const NUMBER_COLUMN = 3.5 * PAGE.fontSize;
const SECRETS = ["Only the author reads this", "A. Private"];
const LONG_TITLE =
  "In Which the Keeper of the Northern Light Finally Writes Down Everything the Sea Has Told Her Across Forty Winters";

interface Choice {
  titlePage: boolean;
  contents: boolean;
}

const ready = (page: Page) =>
  expect(printStatus(page)).toContainText("PDF ready", { timeout: 120_000 });

/** Change the front-matter choice on the page and wait for its PDF. */
async function choose(page: Page, choice: Choice) {
  const box = (name: string) =>
    page.getByRole("checkbox", { name, exact: true });
  const changed =
    (await box("Title page").isChecked()) !== choice.titlePage ||
    (await box("Contents").isChecked()) !== choice.contents;
  await box("Title page").setChecked(choice.titlePage);
  await box("Contents").setChecked(choice.contents);
  if (changed) await expect(printStatus(page)).not.toContainText("PDF ready");
  await ready(page);
}

const body = (pdf: PdfFacts, index: number) =>
  pdf.pages[index]?.items.filter((item) => item.y > PAGE.margin) ?? [];
const footerText = (pdf: PdfFacts, index: number) =>
  (pdf.pages[index]?.items ?? [])
    .filter((item) => item.y < PAGE.margin)
    .map((item) => item.str)
    .join("");

/**
 * Check one PDF's front matter against the choice it was made with: its
 * page count, continuous numbering, contents numbers and links that agree
 * with the chapter destinations, and totals that add up.
 */
function verifyFrontMatter(
  pdf: PdfFacts,
  ids: string[],
  choice: Choice,
): number {
  const first = pdf.destinations[ids[0] ?? ""] ?? 0;
  const front = first - 1;
  const titlePages = choice.titlePage ? 1 : 0;
  if (choice.contents) expect(front).toBeGreaterThan(titlePages);
  else expect(front).toBe(titlePages);

  // One physical page sequence; every page but the title page shows its
  // own index, and no page is blank.
  for (const index of pdf.pages.keys()) {
    expect(body(pdf, index).length).toBeGreaterThan(0);
    expect(footerText(pdf, index)).toBe(
      choice.titlePage && index === 0 ? "" : String(index + 1),
    );
  }
  if (choice.titlePage)
    expect(body(pdf, 0).map((item) => item.str)).toEqual(["The Tidewater"]);

  // Chapters start on fresh, consecutive pages after the front matter.
  const starts = ids.map((id) => pdf.destinations[id] ?? 0);
  expect(starts[0]).toBe(front + 1);
  for (const [index, start] of starts.entries())
    expect(start).toBeGreaterThan(starts[index - 1] ?? front);

  if (!choice.contents) {
    for (const page of pdf.pages) expect(page.links).toEqual([]);
    return front;
  }
  const contents = pdf.pages.slice(titlePages, front);
  expect(contents[0]?.text).toMatch(/^Contents/);
  // Numbers sit right-aligned in their column; titles never reach into it.
  const numbers: number[] = [];
  for (const page of contents)
    for (const item of page.items.filter((entry) => entry.y > PAGE.margin)) {
      const right = item.x + item.width;
      if (Math.abs(right - TEXT_RIGHT) < 1 && /^\d+$/.test(item.str))
        numbers.push(Number(item.str));
      else expect(right).toBeLessThanOrEqual(TEXT_RIGHT - NUMBER_COLUMN + 1);
    }
  expect(numbers).toEqual(starts);
  const links = contents.flatMap((page) => page.links);
  expect([...new Set(links)]).toEqual(ids);
  for (const page of pdf.pages.slice(front)) expect(page.links).toEqual([]);
  return front;
}

/** The range table: front matter plus every chapter equals the total. */
async function verifyRanges(page: Page, pdf: PdfFacts, front: number) {
  const rows = await rangeRows(page);
  const total = pdf.pages.length;
  expect(rows.at(-1)).toEqual(["Total", `1–${total}`, String(total)]);
  const parts = rows.slice(0, -1);
  if (front)
    expect(parts[0]).toEqual([
      "Front matter",
      front === 1 ? "1" : `1–${front}`,
      String(front),
    ]);
  else expect(parts[0]?.[0]).not.toBe("Front matter");
  expect(parts.reduce((sum, row) => sum + Number(row[2]), 0)).toBe(total);
}

async function attachPages(
  testInfo: TestInfo,
  page: Page,
  bytes: Buffer,
  name: string,
  numbers: number[],
) {
  for (const number of numbers) {
    const path = testInfo.outputPath(`${name}-page-${number}.png`);
    await writeFile(path, await renderPdfPage(page, bytes, number));
    await testInfo.attach(`${name}-page-${number}.png`, {
      path,
      contentType: "image/png",
    });
  }
}

test("each front-matter combination prints consistent pages without changing the book", async ({
  page,
}, testInfo) => {
  test.setTimeout(360_000);
  const saved = bookWith(
    [
      chapter("c1", "Arrival", [paragraph("p1", "Rain fell on the harbour.")]),
      chapter("c2", LONG_TITLE, [paragraph("p2", "The keeper wrote.")]),
      longChapter("c3", "The Long Night", 40),
      chapter("c4", "", [paragraph("p4", "An untitled chapter speaks.")]),
      chapter("c5", "Coda", []),
    ],
    (book) => {
      book.author = "A. Private";
      book.notes = [
        {
          id: "n1",
          chapterId: "c1",
          title: "Private",
          body: "Only the author reads this",
          anchor: { kind: "chapter" },
        },
      ];
    },
  );
  const ids = ["c1", "c2", "c3", "c4", "c5"];
  await seedBook(page, saved);
  const before = await storedBook(page);
  await openBook(page, "print");
  await ready(page);
  await expect(page.getByRole("group", { name: "Front matter" })).toBeVisible();

  const choices: Choice[] = [
    { titlePage: false, contents: false },
    { titlePage: true, contents: false },
    { titlePage: true, contents: true },
    { titlePage: false, contents: true },
  ];
  for (const choice of choices) {
    await choose(page, choice);
    const { bytes } = await downloadCurrentPdf(page);
    const pdf = await inspectPdf(page, bytes, ids);
    const front = verifyFrontMatter(pdf, ids, choice);
    await verifyRanges(page, pdf, front);
    const name = `${choice.titlePage ? "title" : "no-title"}-${choice.contents ? "contents" : "no-contents"}`;
    await testInfo.attach(`${name}.pdf`, {
      body: bytes,
      contentType: "application/pdf",
    });
    if (front) await attachPages(testInfo, page, bytes, name, [1, front]);
    const text = pdf.pages.map((item) => item.text).join("\n");
    expect(text).toContain("Untitled chapter 4");
    for (const secret of SECRETS) {
      expect(text).not.toContain(secret);
      expect(pdf.metadata).not.toContain(secret);
      expect(pdfSource(bytes)).not.toContain(secret);
    }
  }

  // Front matter is a print setting: the book is untouched and the choice
  // is remembered for the next visit.
  expect(await storedBook(page)).toEqual(before);
  await page.reload();
  await ready(page);
  await expect(
    page.getByRole("checkbox", { name: "Title page", exact: true }),
  ).not.toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Contents", exact: true }),
  ).toBeChecked();
  // The recommended layout keeps the front-matter choice.
  await page
    .getByRole("button", { name: "Use the recommended layout" })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Contents", exact: true }),
  ).toBeChecked();
});

test("long contents wrap their titles and continue across numbered pages", async ({
  page,
}, testInfo) => {
  test.setTimeout(360_000);
  const chapters = Array.from({ length: 64 }, (_, index) =>
    chapter(
      `c${index + 1}`,
      index % 9 === 4 ? `${LONG_TITLE} (${index + 1})` : `Chapter ${index + 1}`,
      [paragraph(`p${index + 1}`, `Chapter ${index + 1} begins here.`)],
    ),
  );
  chapters[10] = longChapter("c11", "A Longer Middle", 300);
  const ids = chapters.map((item) => item.id);
  await seedBook(page, bookWith(chapters));
  await openBook(page, "print");
  await ready(page);
  await choose(page, { titlePage: true, contents: true });
  const { bytes } = await downloadCurrentPdf(page);
  const pdf = await inspectPdf(page, bytes, ids);
  const front = verifyFrontMatter(pdf, ids, {
    titlePage: true,
    contents: true,
  });
  await verifyRanges(page, pdf, front);
  await testInfo.attach("long-contents.pdf", {
    body: bytes,
    contentType: "application/pdf",
  });
  await attachPages(testInfo, page, bytes, "long-contents", [2, front]);
  // The contents needs more than one page, and three-digit page numbers fit.
  expect(front).toBeGreaterThanOrEqual(3);
  expect(pdf.pages.length).toBeGreaterThan(100);
  // A long title wraps onto further lines beside its number.
  const contents = pdf.pages.slice(1, front);
  const lines = new Set(
    contents
      .flatMap((item) => item.items)
      .filter((item) => /Forty|Winters|Northern|Everything/.test(item.str))
      .map((item) => Math.round(item.y)),
  );
  expect(lines.size).toBeGreaterThan(6);
});

test("contents that never settle stop with an actionable message, and settled ones match their destinations", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto("/experiments.html");
  const result = await page.evaluate(async () => {
    const fixture = await window.experiments.printFixture(0);
    // One pass can only print placeholders, so its numbers never agree.
    const unsettled = await window.experiments
      .generatePdf(fixture, { maxPasses: 1 })
      .then(
        () => "made",
        (error: unknown) =>
          error instanceof Error ? `${error.name}: ${error.message}` : "?",
      );
    const without = await window.experiments.generatePdf(
      {
        ...fixture,
        layout: {
          ...fixture.layout,
          frontMatter: { titlePage: true, contents: false },
        },
      },
      { maxPasses: 1 },
    );
    const settled = await window.experiments.generatePdf(fixture);
    return {
      unsettled,
      without: { front: without.frontMatterPages, passes: without.passes },
      settled: {
        passes: settled.passes,
        front: settled.frontMatterPages,
        total: settled.totalPages,
        sum: settled.chapters.reduce(
          (sum, chapter) => sum + chapter.end - chapter.start + 1,
          settled.frontMatterPages,
        ),
      },
    };
  });
  expect(result.unsettled).toBe(
    "ContentsNotSettledError: The contents page numbers still changed after 1 layout passes, so no PDF was made. Try again, or turn off “Contents” under Front matter to make the PDF without it.",
  );
  expect(result.without).toEqual({ front: 1, passes: 1 });
  expect(result.settled.passes).toBe(2);
  expect(result.settled.front).toBe(2);
  expect(result.settled.sum).toBe(result.settled.total);
});
