import { openBook } from "./book-navigation";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  decodablePicture,
  longChapter,
  paragraph,
  replaceStoredBook,
  revisedBook,
  seedBook,
  storedBook,
  withDatabase,
} from "./reader-fixtures";
import { downloadCurrentPdf, inspectPdf, printStatus } from "./print-fixtures";
import type { Block } from "../../src/features/manuscript";
import type { WritingChapter } from "../../src/features/book";

const GENERATION = { timeout: 120_000 };
const pages = (page: Page) => page.locator("#progress-pages");
const pageRows = (page: Page) =>
  pages(page)
    .locator("tbody tr")
    .evaluateAll((rows) =>
      rows.map((row) =>
        [...row.children].map((cell) => cell.textContent ?? ""),
      ),
    );
const awaitState = (page: Page, state: string) =>
  expect(pages(page)).toHaveAttribute("data-state", state, GENERATION);
const printReady = (page: Page) =>
  expect(printStatus(page)).toContainText("PDF ready", GENERATION);

/** Progress rows for a PDF, derived from its own pages and destinations. */
async function expectedRows(
  page: Page,
  ids: string[],
  titles: string[],
): Promise<string[][]> {
  const pdf = await inspectPdf(
    page,
    (await downloadCurrentPdf(page)).bytes,
    ids,
  );
  const total = pdf.pages.length;
  const starts = ids.map((id) => pdf.destinations[id] ?? 0);
  const front = (starts[0] ?? 1) - 1;
  const span = (start: number, end: number) =>
    start === end ? `${start}` : `${start}–${end}`;
  const rows = starts.map((start, index) => {
    const end = (starts[index + 1] ?? total + 1) - 1;
    return [titles[index] ?? "", String(end - start + 1), span(start, end)];
  });
  const counted = rows.reduce((sum, row) => sum + Number(row[1]), front);
  expect(counted).toBe(total);
  return [
    ...(front ? [["Front matter", String(front), span(1, front)]] : []),
    ...rows,
    ["Total", String(total), span(1, total)],
  ];
}

const pictureBlock = (id: string, assetId: string, width: string): Block =>
  ({
    id,
    kind: "picture",
    assetId,
    caption: "The harbour at dawn",
    alt: "Harbour",
    decorative: false,
    width,
  }) as Block;
const omittedBlock: Block = {
  id: "gone",
  kind: "picture",
  omitted: {
    name: "lost.png",
    mediaType: "image/png",
    size: 10,
    width: 4,
    height: 3,
    sha256: "a".repeat(64),
  },
  caption: "Low tide, remembered",
  alt: "Lost",
  decorative: false,
  width: "small",
} as Block;
const pictured = (assetId: string, width: string): WritingChapter => {
  const base = longChapter("c1", "Arrival", 24);
  return {
    ...base,
    document: {
      version: 1,
      blocks: [
        ...base.document.blocks,
        pictureBlock("pic", assetId, width),
        omittedBlock,
      ],
    },
  };
};
const IDS = ["c1", "c2", "c3"];
/** The total page count of progress or PDF rows. */
const totalOf = (rows: string[][]) => rows.at(-1)?.[1] ?? "";
const TITLES = ["Arrival", "Interlude", "The Long Night"];

test("progress page counts equal the actual PDF for every front-matter choice, with title-only chapters and omitted pictures", async ({
  page,
  context,
}) => {
  test.setTimeout(600_000);
  const picture = await decodablePicture(300, 200);
  const saved = bookWith([
    pictured(picture.metadata.id, "medium"),
    chapter("c2", "Interlude", []),
    longChapter("c3", "The Long Night", 40),
  ]);
  await seedBook(page, saved, [picture]);
  const before = await storedBook(page);
  const print = await context.newPage();
  await openBook(page, "progress");
  await expect(pages(page)).toHaveAttribute("data-state", "calculating");
  await expect(pages(page).locator("h2")).toHaveText("Estimated print pages");
  await expect(pages(page).getByRole("status")).toContainText("Calculating");
  // Word counts are usable while pages are calculated.
  await expect(page.locator("#progress-total")).not.toBeEmpty();

  await openBook(print, "print");
  for (const choice of [
    { titlePage: false, contents: false },
    { titlePage: true, contents: false },
    { titlePage: false, contents: true },
    { titlePage: true, contents: true },
  ]) {
    const box = (name: string) =>
      print.getByRole("checkbox", { name, exact: true });
    const changed =
      (await box("Title page").isChecked()) !== choice.titlePage ||
      (await box("Contents").isChecked()) !== choice.contents;
    await box("Title page").setChecked(choice.titlePage);
    await box("Contents").setChecked(choice.contents);
    if (changed)
      await expect(printStatus(print)).not.toContainText("PDF ready");
    await printReady(print);
    const expected = await expectedRows(print, IDS, TITLES);
    // The progress tab follows the stored layout without a reload.
    await expect(async () => {
      await expect(pages(page)).toHaveAttribute("data-state", "current");
      expect(await pageRows(page)).toEqual(expected);
    }).toPass(GENERATION);
    expect(expected[0]?.[0] === "Front matter").toBe(
      choice.titlePage || choice.contents,
    );
    // The title-only chapter occupies exactly its own page.
    expect(expected.find((row) => row[0] === "Interlude")?.[1]).toBe("1");
  }
  await expect(pages(page).locator("h2")).toHaveText("Print pages");
  await expect(page.locator(".pages-total dd")).toHaveText(
    totalOf(await pageRows(page)),
  );
  expect(await storedBook(page)).toEqual(before);
});
test("layout and picture changes mark counts out of date until the new PDF's counts are current", async ({
  page,
  context,
}) => {
  test.setTimeout(480_000);
  const picture = await decodablePicture(300, 200);
  const saved = bookWith([
    pictured(picture.metadata.id, "small"),
    chapter("c2", "Interlude", []),
    longChapter("c3", "The Long Night", 40),
  ]);
  await seedBook(page, saved, [picture]);
  const seeded = await storedBook(page);
  await openBook(page, "progress");
  await awaitState(page, "current");
  const first = await pageRows(page);

  // A print-preference change made on the print page.
  const print = await context.newPage();
  await openBook(print, "print");
  await printReady(print);
  await print.getByLabel("Text size (pt)").fill("14");
  await print.getByLabel("Font", { exact: true }).selectOption("sans");
  await awaitState(page, "out-of-date");
  await expect(pages(page).locator("h2")).toHaveText("Estimated print pages");
  await expect(pages(page).getByRole("status")).toContainText(
    `Out of date: last-known estimated print pages from saved revision ${seeded.revision}`,
  );
  await expect(page.locator(".pages-total dd")).toContainText("(out of date)");
  await expect(pages(page).getByRole("table")).toContainText("out of date");
  await awaitState(page, "current");
  await printReady(print);
  const larger = await expectedRows(print, IDS, TITLES);
  expect(await pageRows(page)).toEqual(larger);
  expect(Number(totalOf(larger))).toBeGreaterThan(Number(totalOf(first)));

  // A picture change saved by the writing app.
  await replaceStoredBook(
    page,
    revisedBook(seeded, [
      pictured(picture.metadata.id, "full"),
      chapter("c2", "Interlude", []),
      longChapter("c3", "The Long Night", 40),
    ]),
  );
  await awaitState(page, "out-of-date");
  await awaitState(page, "current");
  await expect(pages(page).getByRole("status")).toContainText(
    `saved revision ${seeded.revision + 1}`,
  );
  await print.reload();
  await printReady(print);
  expect(await pageRows(page)).toEqual(await expectedRows(print, IDS, TITLES));
});

test("print failures show actionable errors while words and writing stay usable, then recover", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const saved = bookWith([
    chapter("c1", "Arrival", [paragraph("p1", "A seed 🌱 grows.")]),
  ]);
  await seedBook(page, saved);
  const seeded = await storedBook(page);
  await openBook(page, "progress");
  await awaitState(page, "failed");
  await expect(pages(page).getByRole("alert")).toContainText(
    "Print page counts could not be calculated.",
  );
  await expect(pages(page).getByRole("alert")).toContainText(
    "cannot draw U+1F331",
  );
  await expect(
    pages(page).getByRole("button", { name: "Retry page counts" }),
  ).toBeVisible();
  await expect(pages(page).getByRole("status")).toHaveText(
    "No print page counts are available yet.",
  );
  await expect(pages(page).getByRole("table")).toHaveCount(0);
  await expect(page.locator("#progress-total")).not.toBeEmpty();
  await expect(page.locator("#progress-error")).toBeHidden();

  // Retrying the same failing input fails again, explicitly.
  await pages(page).getByRole("button", { name: "Retry page counts" }).click();
  await awaitState(page, "failed");

  // Fixing the text produces current counts.
  await replaceStoredBook(
    page,
    revisedBook(seeded, [
      chapter("c1", "Arrival", [paragraph("p1", "A seed grows.")]),
    ]),
  );
  await awaitState(page, "current");
  expect(await pageRows(page)).toEqual([
    ["Arrival", "1", "1"],
    ["Total", "1", "1"],
  ]);

  // Print layout settings are reachable from progress.
  await pages(page)
    .getByRole("link", { name: "print layout settings" })
    .click();
  await expect(page).toHaveURL(/\/print\.html\?entry=[^#]+$/);
  await page.goBack();
  await expect(page.locator("#progress-total")).toHaveText("3");
  await page.getByRole("link", { name: "Write", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toContainText("A seed grows.");
});

test("a missing picture file explains how to fix it, without a retry that cannot help", async ({
  page,
}) => {
  const picture = await decodablePicture();
  await seedBook(
    page,
    bookWith([
      chapter("c1", "Arrival", [
        paragraph("p1", "Before the picture."),
        pictureBlock("pic", picture.metadata.id, "full"),
      ]),
    ]),
    [picture],
  );
  await withDatabase(
    page,
    `const tx = db.transaction("assets", "readwrite");
     await request(tx.objectStore("assets").delete(argument));`,
    picture.metadata.id,
  );
  await openBook(page, "progress");
  await awaitState(page, "failed");
  await expect(pages(page).getByRole("alert")).toContainText(
    "Reattach it from the Pictures panel in the editor, or restore a full backup.",
  );
  await expect(
    pages(page).getByRole("button", { name: "Retry page counts" }),
  ).toBeHidden();
  // "Before the picture." plus its caption, "The harbour at dawn".
  await expect(page.locator("#progress-total")).toHaveText("7");
});

test("last-known counts stay labeled out of date when the book can no longer be printed", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const saved = bookWith([
    chapter("c1", "Arrival", [paragraph("p1", "One two three.")]),
  ]);
  await seedBook(page, saved);
  const seeded = await storedBook(page);
  await openBook(page, "progress");
  await awaitState(page, "current");
  await replaceStoredBook(
    page,
    revisedBook(seeded, [
      chapter("c1", "Arrival", [paragraph("p1", "One two 🌱 three.")]),
    ]),
  );
  await awaitState(page, "failed");
  await expect(pages(page).getByRole("status")).toHaveText(
    `Out of date: last-known estimated print pages from saved revision ${seeded.revision}.`,
  );
  await expect(page.locator(".pages-total dd")).toHaveText("1 (out of date)");
  await expect(pages(page).getByRole("table")).toHaveAccessibleName(
    `Print pages by chapter (out of date, saved revision ${seeded.revision})`,
  );
});
