import { openBook } from "./book-navigation";
import { readFile } from "node:fs/promises";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";

test("the prepared print page makes and downloads PDFs offline with bundled fonts", async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  await openBook(page);
  await expect(page.locator("#offline-message")).toContainText(
    "Ready to reopen offline",
  );
  await page.getByRole("button", { name: "Create book" }).click();
  await prose(page).focus();
  await page.keyboard.insertText("Written offline: Ελληνικά and Привет.");
  await expect(page.getByRole("status")).toHaveText("Saved");

  // The print route has never been opened while online.
  await context.setOffline(true);
  await page.getByRole("link", { name: "Print and PDF" }).click();
  const status = page.locator(".print-activity");
  await expect(status).toContainText("PDF ready", { timeout: 90_000 });
  const download = async () => {
    const button = page.getByRole("button", {
      name: "Download PDF",
      exact: true,
    });
    await expect(button).toBeEnabled({ timeout: 90_000 });
    const downloading = page.waitForEvent("download");
    await button.click();
    const path = await (await downloading).path();
    if (!path) throw new Error("The PDF download is unavailable.");
    return readFile(path);
  };
  const serif = await download();
  expect(serif.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  expect(serif.toString("latin1")).toContain("NotoSerif");

  await page.getByLabel("Font", { exact: true }).selectOption("sans");
  await expect(
    page.getByRole("button", { name: "Download PDF", exact: true }),
  ).toBeDisabled();
  const sans = await download();
  expect(sans.toString("latin1")).toContain("NotoSans");

  // Front matter is drawn with the same bundled fonts.
  await page
    .getByRole("checkbox", { name: "Contents", exact: true })
    .setChecked(true);
  await expect(
    page.getByRole("button", { name: "Download PDF", exact: true }),
  ).toBeDisabled();
  const withContents = await download();
  expect(withContents.toString("latin1")).toContain("NotoSans");
  await expect(page.locator(".print-ranges tbody tr").first()).toHaveText(
    /^Front matter\s*1\s*1$/,
  );

  // Reopening offline keeps the chosen layout.
  await page.reload();
  await expect(page.getByLabel("Font", { exact: true })).toHaveValue("sans");
  await expect(
    page.getByRole("checkbox", { name: "Contents", exact: true }),
  ).toBeChecked();
  await expect(status).toContainText("PDF ready", { timeout: 90_000 });
});
