import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect, VIEW_CHOICES_KEY } from "./fixtures";
import { prose } from "./transfer-helpers";

const status = (page: Page) => page.locator("#save-status");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const bookDetails = (page: Page) => page.locator("#book-details details");
const smartPunctuation = (page: Page) =>
  page.getByRole("checkbox", {
    name: "Make quotes and dashes typographic as you type",
  });

async function createBook(page: Page, title = "The Lighthouse Keepers") {
  await openBook(page);
  await page.getByLabel("Book title", { exact: true }).fill(title);
  await button(page, "Create book").click();
  await expect(prose(page)).toBeVisible();
}

/** The real first visit: this device has never opened Book details. */
async function asNewDevice(page: Page) {
  await openBook(page);
  await page.evaluate(
    (key) => localStorage.setItem(key, JSON.stringify({})),
    VIEW_CHOICES_KEY,
  );
}

test("the tab title names the book first", async ({ page }) => {
  await createBook(page);
  await expect(page).toHaveTitle(
    "The Lighthouse Keepers · Write · The Novel Way",
  );
  await page.getByLabel("Book title", { exact: true }).fill("Harbour Lights");
  await expect(page).toHaveTitle("Harbour Lights · Write · The Novel Way");
});

test("the page's headings never skip a level", async ({ page }) => {
  await createBook(page);
  // The chapter's own headings are manuscript content, not the page outline.
  const levels = await page
    .locator("h1, h2, h3, h4, h5, h6")
    .evaluateAll((headings) =>
      headings
        .filter(
          (heading) =>
            !heading.closest("#rich-editor .ProseMirror") &&
            heading.getClientRects().length > 0,
        )
        .map((heading) => Number(heading.tagName.slice(1))),
    );
  expect(levels[0]).toBe(1);
  // Each heading is at most one level below the one before it.
  const skips = levels.filter(
    (level, index) => index > 0 && level > (levels[index - 1] ?? 0) + 1,
  );
  expect(skips).toEqual([]);
  for (const name of ["Organize chapters", "Book details"])
    await expect(
      page.getByRole("heading", { level: 2, name, exact: true }),
    ).toBeVisible();
});

test("Book details starts closed and remembers being opened", async ({
  page,
}) => {
  await asNewDevice(page);
  await createBook(page);
  await expect(bookDetails(page)).not.toHaveAttribute("open");
  await expect(page.getByLabel("Author name (optional)")).toBeHidden();

  await page.getByText("Book details", { exact: true }).click();
  await expect(page.getByLabel("Author name (optional)")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Author name (optional)")).toBeVisible();

  await page.getByText("Book details", { exact: true }).click();
  await expect(page.getByLabel("Author name (optional)")).toBeHidden();
  await page.reload();
  await expect(page.getByLabel("Author name (optional)")).toBeHidden();
});

test("the progress page's goal link opens Book details", async ({ page }) => {
  await asNewDevice(page);
  await createBook(page);
  const writing = page.url();
  await page.goto(`${writing}#writing-goal`);
  await page.reload();
  await expect(page.getByLabel("Goal target words")).toBeVisible();
  // Opened for the link, not by the author, so it is not remembered.
  await page.goto(writing);
  await expect(page.getByLabel("Goal target words")).toBeHidden();
});

test("tools that cannot apply yet stay hidden", async ({ page }) => {
  await createBook(page);
  await prose(page).fill("The lamp had been out for three nights.");
  await expect(status(page)).toHaveText("Saved");
  const pictures = page.getByRole("region", { name: "Pictures", exact: true });
  await expect(button(page, "Insert picture…")).toBeVisible();
  await expect(
    pictures.getByRole("heading", { name: "Pictures" }),
  ).toBeHidden();
  await expect(pictures.getByLabel("Pictures in this chapter")).toBeHidden();
  await expect(button(page, "Add note to selected picture")).toBeHidden();
  await expect(button(page, "Undo last note removal")).toBeHidden();

  await button(page, "Add chapter note").click();
  await page
    .getByLabel("Note text", { exact: true })
    .fill("Check the tide tables.");
  await button(page, "Remove note").click();
  await expect(button(page, "Undo last note removal")).toBeVisible();
});

test.describe("smart punctuation", () => {
  async function typeAtEnd(page: Page, text: string) {
    await prose(page).click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(text);
  }

  test("is off by default, so quotes and dashes stay as typed", async ({
    page,
  }) => {
    await createBook(page);
    await page.getByText("Writing preferences", { exact: true }).click();
    await expect(smartPunctuation(page)).not.toBeChecked();
    await typeAtEnd(page, `"It's late," she said -- quietly.`);
    await expect(prose(page)).toHaveText(`"It's late," she said -- quietly.`);
  });

  test("makes quotes curly and two hyphens a dash, and is remembered", async ({
    page,
  }) => {
    await createBook(page);
    await page.getByText("Writing preferences", { exact: true }).click();
    await smartPunctuation(page).check();
    await typeAtEnd(page, `"It's late," she said -- 'quietly'.`);
    await expect(prose(page)).toHaveText(
      "\u201CIt\u2019s late,\u201D she said \u2014 \u2018quietly\u2019.",
    );
    await expect(status(page)).toHaveText("Saved");

    await page.reload();
    await page.getByText("Writing preferences", { exact: true }).click();
    await expect(smartPunctuation(page)).toBeChecked();
  });

  test("Backspace straight after a change puts back what was typed", async ({
    page,
  }) => {
    await createBook(page);
    await page.getByText("Writing preferences", { exact: true }).click();
    await smartPunctuation(page).check();
    await typeAtEnd(page, "Wait--");
    await expect(prose(page)).toHaveText("Wait\u2014");
    await page.keyboard.press("Backspace");
    await expect(prose(page)).toHaveText("Wait--");
    // Only the change just made: the next Backspace deletes as usual.
    await page.keyboard.press("Backspace");
    await expect(prose(page)).toHaveText("Wait-");

    await page.keyboard.type(` "no`);
    await expect(prose(page)).toHaveText("Wait- \u201Cno");
  });
});
