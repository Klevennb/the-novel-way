import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { startBook } from "./transfer-helpers";

const backupArea = (page: Page) =>
  page.getByRole("complementary", { name: "Book backup and restoration" });
const moreDownloads = (page: Page) => page.locator("#more-downloads");
const button = (page: Page, name: string) =>
  backupArea(page).getByRole("button", { name, exact: true });

/** The name of the file a click asks the browser to download. */
async function downloadName(page: Page, name: string): Promise<string> {
  const downloading = page.waitForEvent("download");
  await button(page, name).click();
  return (await downloading).suggestedFilename();
}

test("Back up this book is the one backup action, with transfer and recovery files collapsed beside it", async ({
  page,
}) => {
  await startBook(page);

  // Closed, the backup card offers one download and keeps restore in view.
  await expect(
    backupArea(page).getByRole("button", {
      name: /^(Download|Export|Back up)/,
    }),
  ).toHaveText(["Back up this book"]);
  await expect(
    backupArea(page).getByLabel("Choose full backup", { exact: true }),
  ).toBeVisible();
  await expect(moreDownloads(page)).not.toHaveAttribute("open", "");
  for (const hidden of [
    "Export JSON (pictures not included)",
    "Download backup of current book",
    "Download storage diagnostic for all books and pictures",
  ])
    await expect(button(page, hidden)).toBeHidden();

  expect(await downloadName(page, "Back up this book")).toMatch(
    /^My book .*\.novelway$/,
  );

  // The summary opens from the keyboard and names what it holds.
  await moreDownloads(page)
    .getByText("More download options", { exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await expect(moreDownloads(page)).toHaveAttribute("open", "");
  await expect(
    moreDownloads(page).getByRole("heading", { level: 3 }),
  ).toHaveText([
    "Book transfer",
    "Transfer backup check",
    "Earlier books and legacy recovery",
  ]);

  expect(await downloadName(page, "Export JSON (pictures not included)")).toBe(
    "the-novel-way-transfer.json",
  );
  expect(await downloadName(page, "Download backup of current book")).toMatch(
    /^My book .*\.novelway$/,
  );
  expect(
    await downloadName(
      page,
      "Download storage diagnostic for all books and pictures",
    ),
  ).toBe("the-novel-way-storage-diagnostic.json");
  await expect(
    moreDownloads(page).getByLabel("Import JSON (pictures not included)"),
  ).toBeVisible();
  await expect(page.locator("#backup-error")).toBeEmpty();
});

test("the opened download options fit a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await startBook(page);
  await moreDownloads(page)
    .getByText("More download options", { exact: true })
    .click();
  await expect(
    button(page, "Download storage diagnostic for all books and pictures"),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
