import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";

const status = (page: Page) => page.locator("#save-status");
const waiting = (page: Page) => page.locator("#save-pending");
const field = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function createBook(page: Page) {
  await openBook(page);
  await button(page, "Create book").click();
  await prose(page).fill("The tide turned early.");
  await expect(status(page)).toHaveText("Saved");
}

async function setGoal(page: Page) {
  await field(page, "Goal target words").fill("100");
  await field(page, "Goal start date").fill("2026-12-01");
  await field(page, "Goal end date").fill("2026-12-31");
  await expect(page.locator("[data-goal-range]")).toHaveText(
    "100 words, 2026-12-01 through 2026-12-31.",
  );
  await expect(status(page)).toHaveText("Saved");
}

async function openChapters(page: Page) {
  await page.getByText("Organize chapters", { exact: true }).click();
}

test("book details, the goal and chapter details save as they are typed", async ({
  page,
}) => {
  await createBook(page);
  for (const name of [
    "Save book details",
    "Save writing goal",
    "Save chapter details",
  ])
    await expect(button(page, name)).toHaveCount(0);
  await field(page, "Book title").fill("Harbour Lights");
  await field(page, "Author name (optional)").fill("Ada Byron");
  await setGoal(page);
  await openChapters(page);
  await field(page, "Chapter title").fill("Landfall");
  await field(page, "Chapter status").selectOption("Drafting");
  await field(page, "Chapter word target (optional)").fill("3000");
  await expect(status(page)).toHaveText("Saved");
  await expect(
    page.getByRole("heading", { name: "Harbour Lights", level: 1 }),
  ).toBeVisible();

  await page.reload();
  await expect(field(page, "Book title")).toHaveValue("Harbour Lights");
  await expect(field(page, "Author name (optional)")).toHaveValue("Ada Byron");
  await expect(field(page, "Goal target words")).toHaveValue("100");
  await openChapters(page);
  await expect(field(page, "Chapter title")).toHaveValue("Landfall");
  await expect(field(page, "Chapter status")).toHaveValue("Drafting");
  await expect(field(page, "Chapter word target (optional)")).toHaveValue(
    "3000",
  );
});

test("a form that cannot save is named in the save bar and can be discarded", async ({
  page,
}) => {
  await createBook(page);
  await setGoal(page);
  const target = field(page, "Goal target words");
  await target.fill("0");
  await expect(page.locator("[data-goal-pending]")).toHaveText(
    "Enter a whole number of words above zero. Until then the goal stays as it was.",
  );
  await expect(status(page)).toHaveText("Unsaved");
  await expect(waiting(page)).toContainText("Writing goal not saved yet.");

  // Retyping the stored value is no change at all.
  await target.fill("100");
  await expect(waiting(page)).toBeHidden();
  await expect(status(page)).toHaveText("Saved");

  // Discard puts back what is stored.
  await target.fill("");
  await field(page, "Book title").fill(" ");
  await expect(waiting(page)).toContainText(
    "Book details and Writing goal not saved yet.",
  );
  await button(page, "Discard goal changes").click();
  await expect(target).toHaveValue("100");
  await expect(target).toBeFocused();
  await expect(waiting(page)).toContainText("Book details not saved yet.");
  await button(page, "Discard book details").click();
  await expect(field(page, "Book title")).toHaveValue("My book");
  await expect(waiting(page)).toBeHidden();
  await expect(status(page)).toHaveText("Saved");
});

test("the save bar goes to a waiting form, even from focus mode", async ({
  page,
}) => {
  await createBook(page);
  await field(page, "Book title").fill("");
  await button(page, "Focus mode").click();
  await expect(page.locator("#book-details")).toBeHidden();
  await expect(waiting(page)).toBeVisible();
  await button(page, "Go to Book details").click();
  await expect(button(page, "Focus mode")).toBeVisible();
  await expect(field(page, "Book title")).toBeFocused();
});

test("only chapter details block chapter moves, and the message names them", async ({
  page,
}) => {
  await createBook(page);
  await openChapters(page);
  await field(page, "New chapter title").fill("Second");
  await button(page, "Create chapter").click();
  await expect(page.getByLabel("Current chapter")).toHaveValue(/.+/);
  await expect(status(page)).toHaveText("Saved");

  // A waiting goal has nothing to do with chapter order.
  await field(page, "Goal target words").fill("0");
  await expect(waiting(page)).toContainText("Writing goal not saved yet.");
  await button(page, "Move chapter up").click();
  await expect(
    page.getByLabel("Current chapter").locator("option").first(),
  ).toHaveText("Second");

  // Chapter details that cannot save hold the chapter, and say why.
  await field(page, "Chapter word target (optional)").fill("0");
  await button(page, "Move chapter down").click();
  await expect(page.locator("#chapter-organization [data-message]")).toHaveText(
    "The chapter details are not saved: Enter a whole word target above zero, or leave the target empty. Fix them, or choose Discard chapter details, before changing chapters.",
  );
  await expect(
    page.getByLabel("Current chapter").locator("option").first(),
  ).toHaveText("Second");
  await button(page, "Discard chapter details").click();
  await button(page, "Move chapter down").click();
  await expect(
    page.getByLabel("Current chapter").locator("option").first(),
  ).toHaveText("Chapter 1");
});
