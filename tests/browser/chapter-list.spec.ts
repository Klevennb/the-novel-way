import type { Page } from "@playwright/test";
import { REMOVE_CHAPTER } from "./chapter-helpers";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

const text = (page: Page) => page.getByLabel("Chapter text", { exact: true });
const heading = (page: Page) => page.locator("#chapter-heading");
const order = (page: Page) =>
  page.getByRole("list", { name: "Manuscript chapter order", exact: true });
const row = (page: Page, title: string) =>
  order(page).getByRole("button", { name: title, exact: true });
const rowDetails = (page: Page, title: string) =>
  order(page)
    .getByRole("listitem")
    .filter({
      has: page.getByRole("button", { name: title, exact: true }),
    })
    .locator(".chapter-row-details");

async function bookWithTwoChapters(page: Page) {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await text(page).fill("One two three");
  await page.getByText("Organize chapters", { exact: true }).click();
  await page.getByLabel("New chapter title", { exact: true }).fill("Storm");
  await page
    .getByRole("button", { name: "Create chapter", exact: true })
    .click();
  await expect(heading(page)).toHaveText("Storm");
}

test("chapter rows open their chapter by pointer and keyboard and mark the open one", async ({
  page,
}) => {
  await bookWithTwoChapters(page);
  await expect(row(page, "Storm")).toHaveAttribute("aria-current", "true");
  await expect(row(page, "Chapter 1")).not.toHaveAttribute("aria-current");
  await expect(rowDetails(page, "Chapter 1")).toHaveText(/ · 3 words$/);
  await expect(rowDetails(page, "Storm")).toHaveText("Not started · 0 words");

  await row(page, "Chapter 1").click();
  await expect(heading(page)).toHaveText("Chapter 1");
  await expect(text(page)).toBeFocused();
  await expect(text(page)).toHaveText("One two three");
  await expect(row(page, "Chapter 1")).toHaveAttribute("aria-current", "true");
  await expect(row(page, "Storm")).not.toHaveAttribute("aria-current");

  await row(page, "Storm").focus();
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText("Storm");
  await expect(text(page)).toBeFocused();
  // The count follows the text as it is typed, by the canonical count.
  await page.keyboard.type("Rain falls");
  await expect(rowDetails(page, "Storm")).toHaveText(/ · 2 words$/);
  await expect(page.locator("#word-count")).toHaveText("2 words");

  await page
    .getByLabel("Chapter status", { exact: true })
    .selectOption("Revising");
  await expect(rowDetails(page, "Storm")).toHaveText("Revising · 2 words");
  await expect(page.locator("#save-status")).toHaveText("Saved");
});

test("a book with no chapters offers a new chapter or one from trash", async ({
  page,
}) => {
  await bookWithTwoChapters(page);
  await page.getByRole("button", { name: REMOVE_CHAPTER }).click();
  await page.getByRole("button", { name: REMOVE_CHAPTER }).click();
  const empty = page.locator("#empty-manuscript");
  await expect(empty).toBeVisible();
  await expect(text(page)).toBeHidden();
  await expect(empty).toContainText("This book has no chapters.");

  // Restore from trash leads to the trash, focused on its first chapter.
  await empty.getByRole("button", { name: "Restore from trash" }).click();
  const restoreStorm = page.getByRole("button", {
    name: "Restore Storm",
    exact: true,
  });
  await expect(restoreStorm).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(empty).toBeHidden();
  await expect(heading(page)).toHaveText("Storm");

  // Create a chapter opens a new one, ready for its first words.
  await page.getByRole("button", { name: REMOVE_CHAPTER }).click();
  await expect(empty).toBeVisible();
  await empty.getByRole("button", { name: "Create a chapter" }).click();
  await expect(empty).toBeHidden();
  await expect(heading(page)).toHaveText("Chapter 1");
  await expect(text(page)).toBeFocused();
  await page.keyboard.type("A fresh start");
  await expect(page.locator("#save-status")).toHaveText("Saved");
  await page.reload();
  await expect(text(page)).toHaveText("A fresh start");
});

test("a read-only tab can still open chapters from the list", async ({
  page,
  context,
}) => {
  await bookWithTwoChapters(page);
  await expect(page.locator("#save-status")).toHaveText("Saved");
  const second = await context.newPage();
  await openBook(second);
  await expect(second.locator("#ownership")).toHaveText(/^Read-only/);
  await second.getByText("Organize chapters", { exact: true }).click();
  await row(second, "Chapter 1").click();
  await expect(heading(second)).toHaveText("Chapter 1");
  await expect(row(second, "Chapter 1")).toHaveAttribute(
    "aria-current",
    "true",
  );
});
