import { writeFile } from "node:fs/promises";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  decodablePicture,
  longChapter,
  paragraph,
  seedBook,
  withoutChapter,
} from "./reader-fixtures";
import {
  downloadCurrentPdf,
  inspectPdf,
  pdfSource,
  printStatus,
  rangeRows,
  renderPdfPage,
} from "./print-fixtures";

const SECRETS = [
  "Only the author reads this",
  "Excerpt of private context",
  "Act One",
  "Revising",
  "Drafting",
  "Map of the harbour",
  "A lighthouse on a cliff",
  "unused-alt-for-omitted",
  "private-file.png",
  "A. Private",
  "Trashed chapter text",
];

async function illustratedBook() {
  const picture = await decodablePicture(120, 80);
  const saved = bookWith(
    [
      {
        ...chapter("c1", "Arrival", [
          {
            id: "h1",
            kind: "heading",
            level: 1,
            runs: [{ text: "Harbour", marks: [] }],
          },
          {
            id: "p1",
            kind: "paragraph",
            runs: [
              { text: "Rain fell on ", marks: [] },
              { text: "Ålesund", marks: ["italic"] },
              { text: " and ", marks: [] },
              { text: "the roofs", marks: ["bold"] },
              { text: ". Ελληνικά και Привет.", marks: [] },
            ],
          },
          {
            id: "q1",
            kind: "quotation",
            runs: [{ text: "Hold fast.", marks: [] }],
          },
          { id: "sb", kind: "scene-break" },
          {
            id: "pic",
            kind: "picture",
            assetId: picture.metadata.id,
            caption: "The old light",
            alt: "A lighthouse on a cliff",
            decorative: false,
            width: "medium",
          },
          {
            id: "gone",
            kind: "picture",
            omitted: {
              name: "private-file.png",
              mediaType: "image/png",
              size: 10,
              width: 4,
              height: 3,
              sha256: "a".repeat(64),
            },
            caption: "Low tide, remembered",
            alt: "unused-alt-for-omitted",
            decorative: false,
            width: "small",
          },
          {
            id: "ph",
            kind: "picture-placeholder",
            description: "Map of the harbour",
          },
          paragraph("p2", "The end of the first chapter."),
        ]),
        status: "Revising",
      },
      { ...chapter("c2", "Interlude", []), status: "Drafting" },
      longChapter("c3", "The Long Night", 80),
      chapter("c4", "", [paragraph("p4", "An untitled chapter speaks.")]),
      chapter("cut", "Cut", [paragraph("pc", "Trashed chapter text")]),
    ],
    (book) => {
      book.author = "A. Private";
      book.groups = [{ id: "g1", title: "Act One", chapterIds: ["c1"] }];
      book.notes = [
        {
          id: "n1",
          chapterId: "c1",
          title: "Private",
          body: "Only the author reads this",
          anchor: {
            kind: "range",
            from: { blockId: "p1", offset: 0 },
            to: { blockId: "p1", offset: 4 },
            excerpt: "Rain",
            context: { before: "", after: "Excerpt of private context" },
          },
        },
      ];
    },
  );
  return { saved: withoutChapter(saved, "cut"), picture };
}

test("downloads the current book as a PDF whose page ranges come from its own bytes", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const { saved, picture } = await illustratedBook();
  await seedBook(page, saved, [picture]);
  await page.goto("/print.html");
  await expect(printStatus(page)).toContainText("PDF ready", {
    timeout: 90_000,
  });
  await expect(page.locator(".print-book")).toHaveText(
    /^“The Tidewater” · saved revision \d+$/,
  );
  const { bytes, fileName } = await downloadCurrentPdf(page);
  expect(fileName).toBe("The Tidewater.pdf");
  expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  const ids = ["c1", "c2", "c3", "c4"];
  const pdf = await inspectPdf(page, bytes, ids);
  await testInfo.attach("book.pdf", {
    body: bytes,
    contentType: "application/pdf",
  });
  // Rendered pages are kept as evidence of the actual layout.
  for (const number of [1, 2, 3]) {
    const path = testInfo.outputPath(`page-${number}.png`);
    await writeFile(path, await renderPdfPage(page, bytes, number));
    await testInfo.attach(`page-${number}.png`, {
      path,
      contentType: "image/png",
    });
  }

  // The table shows the artifact's own ranges: chapters start on new pages,
  // with no front matter yet, and their pages add up to the total.
  const rows = await rangeRows(page);
  const total = pdf.pages.length;
  expect(rows.at(-1)).toEqual(["Total", `1–${total}`, String(total)]);
  const chapters = rows.slice(0, -1);
  expect(chapters.map((row) => row[0])).toEqual([
    "Arrival",
    "Interlude",
    "The Long Night",
    "Untitled chapter 4",
  ]);
  expect(pdf.destinations.c1).toBe(1);
  let expected = 1;
  for (const [index, id] of ids.entries()) {
    const start = pdf.destinations[id];
    expect(start).toBe(expected);
    const row = chapters[index];
    const count = Number(row?.[2]);
    expect(row?.[1]).toBe(
      count === 1 ? `${start}` : `${start}–${(start ?? 0) + count - 1}`,
    );
    expected += count;
  }
  expect(expected - 1).toBe(total);
  expect(Number(chapters[2]?.[2])).toBeGreaterThan(3);

  // Every chapter, including the title-only one, opens its own page.
  expect(pdf.pages[0]?.text).toMatch(/^Arrival/);
  const interlude = pdf.pages[(pdf.destinations.c2 ?? 0) - 1];
  expect(interlude?.text.replace(/\s+/g, " ").trim()).toBe(
    `Interlude ${pdf.destinations.c2}`,
  );
  expect(pdf.pages[(pdf.destinations.c4 ?? 0) - 1]?.text).toMatch(
    /^Untitled chapter 4 An untitled chapter speaks\./,
  );

  // A paragraph following another gets the 1.5 em first-line indent.
  const longStart = pdf.pages[(pdf.destinations.c3 ?? 0) - 1]?.items ?? [];
  const lineStart = (prefix: string) =>
    longStart.find((item) => item.str.startsWith(prefix))?.x;
  expect(lineStart("Paragraph 1 of")).toBeCloseTo(54, 0);
  expect(lineStart("Paragraph 2 of")).toBeCloseTo(54 + 1.5 * 11, 0);

  const text = pdf.pages.map((item) => item.text).join("\n");
  for (const expectedText of [
    "Harbour",
    "Ålesund",
    "Ελληνικά",
    "Привет",
    "Hold fast.",
    "The old light",
    "Low tide, remembered",
    "Paragraph 80 of The Long Night.",
  ])
    expect(text).toContain(expectedText);
  for (const secret of SECRETS) {
    expect(text).not.toContain(secret);
    expect(pdf.metadata).not.toContain(secret);
    expect(pdfSource(bytes)).not.toContain(secret);
  }

  // The one available picture fits the text block without distortion.
  const images = pdf.pages.flatMap((item) => item.images);
  expect(images).toHaveLength(1);
  const [image] = images;
  const first = pdf.pages[0];
  if (!image || !first) throw new Error("Picture missing from the PDF");
  expect(image.width / image.height).toBeCloseTo(120 / 80, 2);
  expect(image.width).toBeCloseTo(324 * 0.65, 0);
  expect(image.x).toBeGreaterThanOrEqual(54 - 0.5);
  expect(image.x + image.width).toBeLessThanOrEqual(first.width - 54 + 0.5);
  expect(image.y).toBeGreaterThanOrEqual(54 - 0.5);
  expect(image.y + image.height).toBeLessThanOrEqual(first.height - 54 + 0.5);
  expect([first.width, first.height]).toEqual([432, 648]);

  // Body text stays inside the margins; numbers sit in the bottom margin.
  for (const [index, item] of pdf.pages.entries()) {
    const body = item.items.filter((entry) => entry.y > 54);
    for (const entry of body) {
      expect(entry.x).toBeGreaterThanOrEqual(53.5);
      expect(entry.x + entry.width).toBeLessThanOrEqual(432 - 53.5);
      expect(entry.y).toBeLessThanOrEqual(648 - 53.5);
    }
    const footer = item.items.filter((entry) => entry.y < 54);
    expect(footer.map((entry) => entry.str).join("")).toBe(String(index + 1));
  }
});

test("an empty installation or manuscript explains why there is no PDF", async ({
  page,
}) => {
  await page.goto("/print.html");
  await expect(printStatus(page)).toContainText(
    "There is no book in this browser yet",
  );
  await expect(
    page.getByRole("button", { name: "Download PDF" }),
  ).toBeDisabled();
  await seedBook(page, bookWith([]));
  await page.goto("/print.html");
  await expect(printStatus(page)).toContainText("no chapters to print");
  await expect(
    page.getByRole("button", { name: "Download PDF" }),
  ).toBeDisabled();
});

test("the writing page links to print and print links back", async ({
  page,
}) => {
  await page.goto("/writing.html");
  await page.getByRole("button", { name: "Create book" }).click();
  await page.getByRole("link", { name: "Print and PDF" }).click();
  await expect(page).toHaveURL(/print\.html$/);
  await expect(printStatus(page)).toContainText("PDF ready", {
    timeout: 60_000,
  });
  await page.getByRole("link", { name: "Read book" }).click();
  await expect(page).toHaveURL(/reader\.html$/);
  await page.goBack();
  await page.getByRole("link", { name: "Write" }).click();
  await expect(page).toHaveURL(/writing\.html$/);
});
