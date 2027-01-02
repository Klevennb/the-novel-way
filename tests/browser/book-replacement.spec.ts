import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { openMoreDownloads } from "./transfer-helpers";

const chapterText = (page: Page) =>
  page.getByRole("textbox", { name: "Chapter text" });
const replacement = (page: Page) =>
  page.getByRole("region", { name: "Transfer backup check" });

async function createWrittenBook(page: Page, text: string) {
  await openBook(page);
  await expect(
    page.getByRole("heading", { name: "Start another book" }),
  ).toBeHidden();
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await chapterText(page).fill(text);
  await expect(page.getByRole("status")).toHaveText("Saved");
  await openMoreDownloads(page);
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

test("transfer checks reject outdated and invalid backups without offering replacement setup", async ({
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

  await expect(chapterText(page)).toHaveText(
    "The first book's only chapter, revised.",
  );
});
