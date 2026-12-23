import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import {
  bookWith,
  longChapter,
  replaceStoredBook,
  revisedBook,
  seedBook,
  storedReading,
} from "./reader-fixtures";
import {
  savedWritingBookSchema,
  withCitations,
  withMarkerStyle,
  type SavedWritingBook,
  type WritingChapter,
} from "../../src/features/book";
import type { Citation } from "../../src/features/citations/content";
import type { Block } from "../../src/features/manuscript";

const LONG_URL =
  "https://example.org/harbour-office/tide-tables/1931/a-very-long-address-without-any-break";
const source = (id: string, title: string): Citation => ({
  id,
  kind: "website",
  title,
  creators: "Harbour Office",
  publication: "",
  published: "1931",
  url: LONG_URL,
  details: "",
});
const text = (value: string) => ({ text: value, marks: [] });

/** A long chapter citing one source twice around a two-line footnote. */
function markedChapter(): WritingChapter {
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
          { kind: "footnote", id: "f1", body: "Harbour log\nSecond line" },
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

function cited(
  saved: SavedWritingBook,
  title = "Tide tables",
): SavedWritingBook {
  const book = withCitations(saved.book, [
    source("tables", title),
    source("unused", "Uncited atlas"),
  ]);
  return savedWritingBookSchema.parse({ revision: saved.revision, book });
}

const markerButtons = (page: Page) =>
  page.locator(".reader-text button[data-marker-id]");
const marker = (page: Page, id: string) =>
  page.locator(`.reader-text button[data-marker-id="${id}"]`);
const dialog = (page: Page) => page.locator("#reader-marker");
const back = (page: Page) =>
  dialog(page).getByRole("button", { name: "Back to the text" });
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

async function openReader(page: Page, saved: SavedWritingBook) {
  await seedBook(page, saved);
  await openBook(page, "reader");
  await expect(markerButtons(page)).toHaveCount(3);
}
/** Scroll a marker to the middle of the screen and let the place save. */
async function readAround(page: Page, id: string, bookId: string) {
  await marker(page, id).evaluate((element) =>
    element.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await expect
    .poll(async () => (await storedReading(page, bookId))?.position?.blockId)
    .toBeTruthy();
  return (await storedReading(page, bookId))?.position;
}

test("keyboard and pointer round trips return to the exact occurrence", async ({
  page,
}) => {
  const saved = cited(bookWith([markedChapter()]));
  await openReader(page, saved);
  await expect(markerButtons(page)).toHaveText([
    "Citation 1",
    "Footnote 2",
    "Citation 3",
  ]);
  const place = await readAround(page, "r1", saved.book.id);
  const top = await scrollY(page);

  // Keyboard: Enter opens the citation, Back to the text returns.
  await marker(page, "r1").focus();
  await page.keyboard.press("Enter");
  await expect(
    dialog(page).getByRole("heading", { name: "Citation 1" }),
  ).toBeVisible();
  await expect(back(page)).toBeFocused();
  await expect(dialog(page)).toContainText("Tide tables");
  await expect(dialog(page)).toContainText("Harbour Office");
  await expect(dialog(page)).toContainText(LONG_URL);
  await expect(dialog(page)).not.toContainText("Uncited atlas");
  await page.keyboard.press("Enter");
  await expect(dialog(page)).not.toBeVisible();
  await expect(marker(page, "r1")).toBeFocused();
  expect(await scrollY(page)).toBe(top);

  // The footnote keeps its line breaks; Escape returns as well.
  await page.keyboard.press("Tab");
  await expect(marker(page, "f1")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    dialog(page).getByRole("heading", { name: "Footnote 2" }),
  ).toBeVisible();
  await expect(dialog(page).locator("p")).toHaveText([
    "Harbour log",
    "Second line",
  ]);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).not.toBeVisible();
  await expect(marker(page, "f1")).toBeFocused();
  expect(await scrollY(page)).toBe(top);

  // Pointer: the repeated citation returns to its own occurrence.
  await marker(page, "r2").click();
  await expect(
    dialog(page).getByRole("heading", { name: "Citation 3" }),
  ).toBeVisible();
  await expect(dialog(page)).toContainText("Tide tables");
  await back(page).click();
  await expect(marker(page, "r2")).toBeFocused();
  expect(await scrollY(page)).toBe(top);

  // Inspecting never moved the remembered reading place.
  await page.waitForTimeout(400);
  expect((await storedReading(page, saved.book.id))?.position).toEqual(place);
});

test("symbol markers read by number and show their symbol", async ({
  page,
}) => {
  const numbered = cited(bookWith([markedChapter()]));
  const saved = savedWritingBookSchema.parse({
    revision: numbered.revision,
    book: withMarkerStyle(numbered.book, "symbols"),
  });
  await openReader(page, saved);
  await expect(markerButtons(page).locator('[aria-hidden="true"]')).toHaveText([
    "*",
    "†",
    "‡",
  ]);
  await expect(page.getByRole("button", { name: "Citation 3" })).toHaveCount(1);
  await readAround(page, "r2", saved.book.id);
  const top = await scrollY(page);
  await marker(page, "r2").focus();
  await page.keyboard.press("Enter");
  const heading = dialog(page).getByRole("heading", { level: 2 });
  await expect(heading).toHaveAccessibleName("Citation 3");
  await expect(heading).toHaveText("Citation 3 (‡)");
  await page.keyboard.press("Enter");
  await expect(marker(page, "r2")).toBeFocused();
  expect(await scrollY(page)).toBe(top);
});

test("newer saves update the open marker, and a removed marker closes with a notice", async ({
  page,
}) => {
  const saved = cited(bookWith([markedChapter()]));
  await openReader(page, saved);
  const place = await readAround(page, "r2", saved.book.id);
  await marker(page, "r2").click();
  await expect(dialog(page)).toContainText("Tide tables");

  // Another tab edits the source: the open citation shows it.
  const edited = cited(
    revisedBook(saved, [markedChapter()]),
    "Tide tables, revised",
  );
  await replaceStoredBook(page, edited);
  await expect(dialog(page)).toContainText("Tide tables, revised", {
    timeout: 15_000,
  });

  // Another tab removes this occurrence: no other reference opens.
  const without = markedChapter();
  const block = without.document.blocks[17];
  if (!block || !("runs" in block)) throw new Error("Fixture block missing");
  block.runs = [text("Again the tables were right.")];
  await replaceStoredBook(
    page,
    cited(revisedBook(edited, [without]), "Tide tables, revised"),
  );
  await expect(page.locator("#reader-marker-notice")).toHaveText(
    "The citation you were reading was removed in a newer saved version of the book. You are back at your reading place.",
    { timeout: 15_000 },
  );
  await expect(dialog(page)).not.toBeVisible();
  await expect(markerButtons(page)).toHaveCount(2);
  await expect(
    page.getByRole("heading", { level: 2, name: "Arrival" }),
  ).toBeFocused();
  await expect
    .poll(async () => (await storedReading(page, saved.book.id))?.position)
    .toMatchObject({ chapterId: "c1", blockId: place?.blockId });
});

test("long details stay readable on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const saved = cited(bookWith([markedChapter()]));
  await openReader(page, saved);
  await marker(page, "r1").evaluate((element) =>
    element.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await marker(page, "r1").click();
  await expect(dialog(page)).toContainText(LONG_URL);
  const overflow = await dialog(page).evaluate(
    (element) => element.scrollWidth - element.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const box = await dialog(page).boundingBox();
  expect(box?.width ?? 999).toBeLessThanOrEqual(320);
});
