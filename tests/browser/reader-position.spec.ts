import { openBook } from "./book-navigation";
import { defaultReadingPreferences } from "../../src/features/reader";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  longChapter,
  replaceStoredBook,
  revisedBook,
  seedBook,
  storedReading,
  withoutChapter,
} from "./reader-fixtures";

const block = (page: Page, id: string) =>
  page.locator(`.reader-text [data-block-id="${id}"]`);
/** Distance of a block's top from the bottom of the sticky reading bar. */
const offsetFromBar = (page: Page, id: string) =>
  block(page, id).evaluate((element) => {
    const bar = document.querySelector(".reader-bar");
    return (
      element.getBoundingClientRect().top -
      (bar?.getBoundingClientRect().bottom ?? 0)
    );
  });
/** Distance of one character of a block's text from the reading bar. */
const characterFromBar = (page: Page, id: string, offset: number) =>
  block(page, id).evaluate((element, offset) => {
    const bar = document.querySelector(".reader-bar");
    const text = element.firstChild;
    if (!(text instanceof Text)) throw new Error("Plain paragraph expected");
    const range = document.createRange();
    range.setStart(text, offset);
    range.setEnd(text, offset + 1);
    return (
      range.getBoundingClientRect().top -
      (bar?.getBoundingClientRect().bottom ?? 0)
    );
  }, offset);
async function scrollToBlock(page: Page, id: string) {
  await block(page, id).evaluate((element) => {
    const bar = document.querySelector(".reader-bar");
    window.scrollBy(
      0,
      element.getBoundingClientRect().top -
        (bar?.getBoundingClientRect().bottom ?? 0) +
        1,
    );
  });
}

test("navigates chapters in manuscript order, including title-only chapters", async ({
  page,
}) => {
  await seedBook(
    page,
    bookWith([
      longChapter("c1", "Arrival", 3),
      chapter("c2", "Interlude", []),
      longChapter("c3", "Departure", 3),
    ]),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await openBook(page, "reader");
  const contents = page.getByRole("navigation", { name: "Contents" });
  await expect(contents.getByRole("button")).toHaveText([
    "Arrival",
    "Interlude (no text yet)",
    "Departure",
  ]);
  await expect(
    contents.getByRole("button", { name: "Arrival" }),
  ).toHaveAttribute("aria-current", "true");
  await expect(
    page.getByRole("button", { name: /^Previous chapter/ }),
  ).toBeHidden();
  await page.getByRole("button", { name: "Next chapter: Interlude" }).click();
  const title = page.getByRole("heading", { level: 2, name: "Interlude" });
  await expect(title).toBeFocused();
  await expect(page.getByText("This chapter has no text yet.")).toBeVisible();
  await page.keyboard.press("Tab");
  await contents.getByRole("button", { name: "Departure" }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { level: 2, name: "Departure" }),
  ).toBeFocused();
  await expect(
    page.getByRole("button", { name: /^Next chapter/ }),
  ).toBeHidden();
  await page
    .getByRole("button", { name: "Previous chapter: Interlude" })
    .click();
  await expect(title).toBeFocused();
});

test("reopens at the remembered block and offset in the same chapter", async ({
  page,
}) => {
  const saved = bookWith([
    longChapter("c1", "Arrival", 5),
    longChapter("c2", "Departure", 60),
  ]);
  await seedBook(page, saved);
  await page.setViewportSize({ width: 390, height: 700 });
  await openBook(page, "reader");
  await page.getByRole("button", { name: "Next chapter: Departure" }).click();
  await scrollToBlock(page, "c2-p30");
  await expect
    .poll(async () => (await storedReading(page, saved.book.id))?.position)
    .toMatchObject({ chapterId: "c2", blockId: "c2-p30", blockIndex: 29 });

  await page.reload();
  await expect(
    page.getByRole("heading", { level: 2, name: "Departure" }),
  ).toBeVisible();
  await expect.poll(() => offsetFromBar(page, "c2-p30")).toBeLessThan(2);
  await expect.poll(() => offsetFromBar(page, "c2-p30")).toBeGreaterThan(-60);

  // Part-way through a paragraph, the first unread character is kept.
  await page.mouse.wheel(0, 70);
  await expect
    .poll(async () => (await storedReading(page, saved.book.id))?.position)
    .toMatchObject({ blockId: "c2-p30", offset: expect.any(Number) });
  await expect
    .poll(
      async () =>
        (await storedReading(page, saved.book.id))?.position?.offset ?? 0,
    )
    .toBeGreaterThan(0);
  const remembered = await storedReading(page, saved.book.id);
  const offset = remembered?.position?.offset ?? 0;
  await page.reload();
  await expect
    .poll(() => characterFromBar(page, "c2-p30", offset))
    .toBeGreaterThanOrEqual(-1);
  await expect
    .poll(() => characterFromBar(page, "c2-p30", offset))
    .toBeLessThan(40);

  // A wider screen reflows text, but the same passage stays at the top.
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.reload();
  await expect
    .poll(() => characterFromBar(page, "c2-p30", offset))
    .toBeGreaterThanOrEqual(-1);
  await expect
    .poll(() => characterFromBar(page, "c2-p30", offset))
    .toBeLessThan(40);
  expect((await storedReading(page, saved.book.id))?.position).toEqual(
    remembered?.position,
  );
});

test("restores the nearest surviving place after content changes", async ({
  page,
}) => {
  const saved = bookWith([
    longChapter("c1", "Arrival", 40),
    longChapter("c2", "Departure", 40),
  ]);
  await seedBook(page, saved);
  await openBook(page, "reader");
  await scrollToBlock(page, "c1-p20");
  await expect
    .poll(async () => (await storedReading(page, saved.book.id))?.position)
    .toMatchObject({ blockId: "c1-p20" });

  // Another tab moves the passage further on and edits around it.
  const moved = longChapter("c1", "Arrival", 40);
  const [passage] = moved.document.blocks.splice(19, 1);
  if (!passage) throw new Error("Fixture passage missing");
  moved.document.blocks.splice(29, 0, passage);
  const second = revisedBook(saved, [
    moved,
    longChapter("c2", "Departure", 40),
  ]);
  await replaceStoredBook(page, second);
  await expect(
    block(page, "c1-p20").locator("xpath=preceding-sibling::*[1]"),
  ).toHaveAttribute("data-block-id", "c1-p30", { timeout: 15_000 });
  await expect.poll(() => offsetFromBar(page, "c1-p20")).toBeLessThan(2);
  await expect.poll(() => offsetFromBar(page, "c1-p20")).toBeGreaterThan(-60);
  await expect
    .poll(async () => (await storedReading(page, saved.book.id))?.position)
    .toMatchObject({ blockId: "c1-p20", blockIndex: 29 });

  // Removing the passage falls back to the block now at its former place.
  const removed = structuredClone(moved);
  removed.document.blocks.splice(29, 1);
  const third = revisedBook(second, [
    removed,
    longChapter("c2", "Departure", 40),
  ]);
  await replaceStoredBook(page, third);
  await expect(block(page, "c1-p20")).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => offsetFromBar(page, "c1-p31")).toBeLessThan(2);
  await expect
    .poll(async () => (await storedReading(page, saved.book.id))?.position)
    .toMatchObject({ chapterId: "c1", blockId: "c1-p31" });

  // Removing the chapter falls back to the chapter now in its position.
  await replaceStoredBook(page, withoutChapter(third, "c1"));
  await expect(
    page.getByRole("heading", { level: 2, name: "Departure" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect
    .poll(async () => (await storedReading(page, saved.book.id))?.position)
    .toMatchObject({ chapterId: "c2", chapterIndex: 0, blockId: "c2-p1" });
});

test("Bookshelf stays at the reading bar and saves the latest scroll before leaving", async ({
  page,
}) => {
  const saved = bookWith([longChapter("c1", "Arrival", 40)]);
  await seedBook(page, saved);
  await openBook(page, "reader");
  const shelf = page.getByRole("link", { name: "Bookshelf" });
  await expect(shelf).toBeInViewport();
  await scrollToBlock(page, "c1-p20");
  await expect(shelf).toBeInViewport();
  await shelf.click();
  await expect(page).toHaveURL(/\/$/);
  expect((await storedReading(page, saved.book.id))?.position).toMatchObject({
    blockId: "c1-p20",
    blockIndex: 19,
  });
});

test("leaving after reflow retains the exact character within the first visible line", async ({
  page,
}) => {
  const saved = bookWith([longChapter("c1", "Arrival", 40)]);
  const position = {
    chapterId: "c1",
    chapterIndex: 0,
    blockId: "c1-p20",
    blockIndex: 19,
    offset: 70,
  };
  await seedBook(page, saved, [], {
    preferences: { ...defaultReadingPreferences },
    position,
  });
  await page.setViewportSize({ width: 390, height: 700 });
  await openBook(page, "reader");
  const distance = () =>
    characterFromBar(page, position.blockId, position.offset);
  await expect.poll(async () => Math.abs(await distance())).toBeLessThan(2);
  await page.setViewportSize({ width: 1024, height: 700 });
  await expect.poll(async () => Math.abs(await distance())).toBeLessThan(2);
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect((await storedReading(page, saved.book.id))?.position).toEqual(
    position,
  );
});

test("an empty manuscript and an empty browser explain where to go", async ({
  page,
}) => {
  await page.goto("/reader.html");
  await expect(
    page.getByRole("link", { name: "Start New Novel" }),
  ).toBeVisible();
  await seedBook(page, bookWith([]));
  await openBook(page, "reader");
  await expect(
    page.getByRole("heading", { name: "This book has no chapters yet" }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toBeHidden();
});
