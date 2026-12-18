import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";

const chapterText = (page: Page) =>
  page.getByRole("textbox", { name: "Chapter text" });
const replacement = (page: Page) =>
  page.getByRole("complementary", { name: "Start another book" });

async function createWrittenBook(page: Page, text: string) {
  await openBook(page);
  await expect(
    page.getByRole("heading", { name: "Start another book" }),
  ).toBeHidden();
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await chapterText(page).fill(text);
  await expect(page.getByRole("status")).toHaveText("Saved");
}

/** Download a full backup through the replacement workflow. */
async function downloadForReplacement(page: Page) {
  const downloading = page.waitForEvent("download");
  await replacement(page)
    .getByRole("button", { name: "Download backup of current book" })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Backup download is missing");
  return {
    name: "book.novelway",
    mimeType: "application/zip",
    buffer: await readFile(path),
  };
}

async function chooseForCheck(
  page: Page,
  file: Awaited<ReturnType<typeof downloadForReplacement>>,
) {
  await replacement(page)
    .getByLabel("Choose the downloaded backup to check")
    .setInputFiles(file);
}

test("a verified backup starts a new template book and keeps the prior book recoverable", async ({
  page,
}) => {
  await createWrittenBook(page, "The first book's only chapter.");
  const region = replacement(page);
  await expect(
    region.getByLabel("New book title", { exact: true }),
  ).toHaveCount(0);

  // A backup taken before later writing does not preserve the current book.
  const early = await downloadForReplacement(page);
  await chapterText(page).fill("The first book's only chapter, revised.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await chooseForCheck(page, early);
  await expect(region.locator("#replacement-error")).toContainText(
    "latest saved writing",
  );
  await expect(region.getByText("New book setup")).toBeHidden();

  // Something that is not a full backup is refused without side effects.
  await region
    .getByLabel("Choose the downloaded backup to check")
    .setInputFiles({
      name: "notes.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"format":"the-novel-way-transfer"}'),
    });
  await expect(region.locator("#replacement-error")).toContainText(
    "current book is unchanged",
  );

  const current = await downloadForReplacement(page);
  await chooseForCheck(page, current);
  await expect(region.getByText(/Backup checked/)).toBeVisible();
  await region
    .getByRole("button", { name: "Cancel starting another book" })
    .click();
  await expect(region.getByText(/was canceled/)).toBeVisible();
  await expect(region.getByText("New book setup")).toBeHidden();

  await chooseForCheck(page, current);
  // The current book stays usable while the new book is set up.
  await expect(chapterText(page)).toBeEditable();
  await region
    .getByLabel("New book title", { exact: true })
    .fill("Second book");
  await region.getByLabel("Light chapter outline").check();
  await region.getByRole("button", { name: "Review new book" }).click();
  const dialog = page.getByRole("dialog", { name: "Start the new book?" });
  await expect(dialog).toContainText("“My book” will be replaced");
  await dialog.getByRole("button", { name: "Keep current book" }).click();
  await expect(chapterText(page)).toHaveText(
    "The first book's only chapter, revised.",
  );

  await region.getByRole("button", { name: "Review new book" }).click();
  await dialog.getByRole("button", { name: "Start new book" }).click();
  await expect(region.getByText(/Started “Second book”/)).toBeVisible();
  await expect(page.locator("#book-title")).toHaveValue("Second book");
  await expect(
    page.getByLabel("Current chapter").locator("option"),
  ).toHaveCount(6);
  await expect(chapterText(page)).toHaveText("");
  await page
    .getByText("Earlier books and legacy recovery", { exact: true })
    .click();
  await expect(
    page
      .getByRole("button", { name: /^Review legacy recovery: My book/ })
      .first(),
  ).toBeVisible();

  await page.reload();
  await expect(page.locator("#book-title")).toHaveValue("Second book");
  await expect(
    page.getByRole("heading", { name: "Start another book" }),
  ).toBeVisible();
  await expect(region.getByText("New book setup")).toBeHidden();
});

test("writing after the backup check requires a new backup before starting the new book", async ({
  page,
}) => {
  await createWrittenBook(page, "Checked words.");
  const region = replacement(page);
  await chooseForCheck(page, await downloadForReplacement(page));
  await region.getByLabel("New book title", { exact: true }).fill("Next book");
  await chapterText(page).fill("Checked words. Then more words.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await region.getByRole("button", { name: "Review new book" }).click();
  await page.getByRole("button", { name: "Start new book" }).click();
  await expect(region.locator("#replacement-error")).toContainText(
    "The book changed after its backup was checked",
  );
  await expect(region.getByText("New book setup")).toBeHidden();
  await expect(chapterText(page)).toHaveText("Checked words. Then more words.");
  await expect(page.locator("#book-title")).toHaveValue("My book");

  // Renewed preservation restores the setup draft and completes the switch.
  await chooseForCheck(page, await downloadForReplacement(page));
  await expect(
    region.getByLabel("New book title", { exact: true }),
  ).toHaveValue("Next book");
  await region.getByRole("button", { name: "Review new book" }).click();
  await page.getByRole("button", { name: "Start new book" }).click();
  await expect(page.locator("#book-title")).toHaveValue("Next book");
  await expect(chapterText(page)).toHaveText("");
});
