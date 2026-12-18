import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  decodablePicture,
  longChapter,
  seedBook,
  storedBook,
  withDatabase,
} from "./reader-fixtures";
import {
  downloadCurrentPdf,
  inspectPdf,
  pdfSource,
  printStatus,
} from "./print-fixtures";

const ready = (page: import("@playwright/test").Page) =>
  expect(printStatus(page)).toContainText("PDF ready", { timeout: 90_000 });

test("layout changes make a new PDF without changing the book, and are remembered", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const picture = await decodablePicture(300, 200);
  const saved = bookWith([
    {
      ...longChapter("c1", "Arrival", 30),
      document: {
        version: 1,
        blocks: [
          ...longChapter("c1", "Arrival", 30).document.blocks,
          {
            id: "pic",
            kind: "picture",
            assetId: picture.metadata.id,
            caption: "Small harbour",
            alt: "Harbour",
            decorative: false,
            width: "small",
          },
        ],
      },
    },
    chapter("c2", "Second", []),
  ]);
  await seedBook(page, saved, [picture]);
  const before = await storedBook(page);
  await openBook(page, "print");
  await ready(page);
  const original = await downloadCurrentPdf(page);
  const first = await inspectPdf(page, original.bytes, ["c1", "c2"]);
  expect(pdfSource(original.bytes)).toContain("NotoSerif");

  await page.getByLabel("Page size").selectOption("a5");
  await page.getByLabel("Font", { exact: true }).selectOption("sans");
  await page.getByLabel("Text size (pt)").fill("13");
  await page.getByLabel("Small pictures (% of text width)").fill("50");
  await expect(
    page.getByRole("button", { name: "Download PDF", exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".print-previous")).toContainText(
    "does not include later changes",
  );
  await ready(page);
  const changed = await downloadCurrentPdf(page);
  const second = await inspectPdf(page, changed.bytes, ["c1", "c2"]);
  expect(second.pages[0]?.width).toBeCloseTo(419.53, 1);
  expect(second.pages[0]?.height).toBeCloseTo(595.28, 1);
  expect(second.pages.length).toBeGreaterThan(first.pages.length);
  expect(pdfSource(changed.bytes)).toContain("NotoSans");
  expect(pdfSource(changed.bytes)).not.toContain("NotoSerif");
  const [image] = second.pages.flatMap((item) => item.images);
  const textWidth = 419.53 - 2 * 54;
  expect(image?.width).toBeCloseTo(textWidth * 0.5, 0);
  expect((image?.width ?? 0) / (image?.height ?? 1)).toBeCloseTo(1.5, 2);
  // Same words in both PDFs: the layout never rewrites manuscript text.
  const words = (facts: typeof first) =>
    facts.pages
      .flatMap((item) => item.items.filter((entry) => entry.y > 54))
      .map((entry) => entry.str)
      .join(" ")
      .split(/\s+/)
      .filter(Boolean);
  expect(words(second)).toEqual(words(first));
  expect(await storedBook(page)).toEqual(before);
  const stored = await withDatabase<unknown>(
    page,
    `const entries = await request(db.transaction("library").objectStore("library").getAll());
     const entry = entries.find(row => row.payload.storageKey === "active");
     return (await request(db.transaction("print").objectStore("print").get([entry.id, argument])))?.payload;`,
    saved.book.id,
  );
  expect(stored).toMatchObject({
    trim: "a5",
    font: "sans",
    fontSize: 13,
    pictureWidths: { small: 50, medium: 65 },
  });

  await page.reload();
  await expect(page.getByLabel("Page size")).toHaveValue("a5");
  await expect(page.getByLabel("Text size (pt)")).toHaveValue("13");
  await ready(page);
  await expect(page.locator(".print-ranges tbody tr").last()).toContainText(
    String(second.pages.length),
  );
});

test("invalid layout values are refused and the last valid layout stays in use", async ({
  page,
}) => {
  await seedBook(page, bookWith([chapter("c1", "Arrival", [])]));
  await openBook(page, "print");
  await ready(page);
  await page.getByLabel("Text size (pt)").fill("30");
  await expect(page.getByRole("alert")).toContainText(
    "The last valid layout is still in use",
  );
  await page.getByLabel("Text size (pt)").fill("");
  await expect(page.getByRole("alert")).toContainText("still in use");
  await page.getByLabel("Text size (pt)").fill("11");
  await page.getByLabel("Small pictures (% of text width)").fill("90");
  await expect(page.getByRole("alert")).toContainText(
    "Small pictures cannot be wider than medium ones",
  );
  await expect(
    page.getByRole("button", { name: "Download PDF", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Use the recommended layout" })
    .click();
  await expect(page.getByLabel("Text size (pt)")).toHaveValue("11");
  await expect(page.getByRole("alert")).toBeHidden();
});

test("an unreadable stored layout falls back to the recommended layout with a notice", async ({
  page,
}) => {
  const saved = bookWith([chapter("c1", "Arrival", [])]);
  await seedBook(page, saved);
  await withDatabase(
    page,
    `const tx = db.transaction("print", "readwrite");
     await request(tx.objectStore("print").put({ id: argument, payload: { trim: "huge" } }));`,
    saved.book.id,
  );
  await openBook(page, "print");
  await ready(page);
  await expect(page.locator(".print-save")).toContainText(
    "could not be read, so the recommended layout is in use",
  );
  await expect(page.getByLabel("Page size")).toHaveValue("6x9");
  await page.getByLabel("Text size (pt)").fill("12");
  await expect(page.locator(".print-save")).toBeHidden();
});
