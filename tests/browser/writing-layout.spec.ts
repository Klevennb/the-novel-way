import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";

const status = (page: Page) => page.locator("#save-status");
const switcher = (page: Page) => page.getByLabel("Current chapter");
const heading = (page: Page) => page.locator("#chapter-heading");

async function createBook(page: Page, text = "Alpha beta") {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill(text);
  await expect(status(page)).toHaveText("Saved");
}

async function createChapter(page: Page, title: string) {
  await page.getByText("Organize chapters", { exact: true }).click();
  await page.getByLabel("New chapter title", { exact: true }).fill(title);
  await page
    .getByRole("button", { name: "Create chapter", exact: true })
    .click();
  await expect(
    switcher(page).locator("option", { hasText: title }),
  ).toHaveCount(1);
}

/** A chapter long enough that the page scrolls well past its start. */
const longChapter = Array.from(
  { length: 60 },
  (_, index) => `Paragraph ${index + 1} of the long chapter.`,
).join("\n");

test("the chapter text is the first thing on the page, and it has focus", async ({
  page,
}) => {
  await createBook(page);
  await page.reload();
  await expect(prose(page)).toBeFocused();
  await expect(prose(page)).toBeInViewport();
  const text = await prose(page).boundingBox();
  const details = await page.locator("#book-details").boundingBox();
  expect(text && details && text.y < details.y).toBe(true);
  // The switcher sits on the chapter title's row, above the text.
  const title = await heading(page).boundingBox();
  const choice = await switcher(page).boundingBox();
  expect(title && choice && text).toBeTruthy();
  if (!title || !choice || !text) return;
  expect(choice.y).toBeLessThan(text.y);
  expect(choice.y + choice.height).toBeGreaterThan(title.y);
  expect(choice.y).toBeLessThan(title.y + title.height);
});

test("the skip link appears on focus and moves focus to the text", async ({
  page,
}) => {
  await createBook(page);
  const skip = page.getByRole("link", {
    name: "Skip to chapter text",
    exact: true,
  });
  await expect(skip).not.toBeInViewport();
  await skip.focus();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(prose(page)).toBeFocused();
});

test("switching chapters names the chapter and puts focus in its text", async ({
  page,
}) => {
  await createBook(page);
  await createChapter(page, "Second");
  await switcher(page).selectOption({ label: "Second" });
  await expect(heading(page)).toHaveText("Second");
  await expect(prose(page)).toBeFocused();
  await page.keyboard.type("Opening line");
  await expect(prose(page)).toHaveText("Opening line");
});

test("reopening returns to the last chapter, cursor and scroll position", async ({
  page,
}) => {
  await createBook(page);
  await createChapter(page, "Second");
  await switcher(page).selectOption({ label: "Second" });
  await prose(page).fill(`${longChapter}\nAlpha beta`);
  await expect(status(page)).toHaveText("Saved");
  // The cursor goes between "Alpha" and " beta" at the end of the chapter.
  await prose(page).press("Control+End");
  for (let step = 0; step < " beta".length; step++)
    await prose(page).press("ArrowLeft");
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(scrolled).toBeGreaterThan(0);
  await page.reload();
  await expect(heading(page)).toHaveText("Second");
  await expect(prose(page)).toBeFocused();
  const reopened = await page.evaluate(() => window.scrollY);
  expect(Math.abs(reopened - scrolled)).toBeLessThan(4);
  await page.keyboard.type("X");
  await expect(prose(page)).toContainText("AlphaX beta");
});

test("each chapter keeps its own cursor when the author switches back", async ({
  page,
}) => {
  await createBook(page, "First chapter words");
  await prose(page).press("Control+Home");
  await createChapter(page, "Second");
  await switcher(page).selectOption({ label: "Second" });
  await page.keyboard.type("Second chapter words");
  await expect(status(page)).toHaveText("Saved");
  await switcher(page).selectOption({ label: "Chapter 1" });
  await expect(prose(page)).toBeFocused();
  await page.keyboard.type("> ");
  await expect(prose(page)).toHaveText("> First chapter words");
});
