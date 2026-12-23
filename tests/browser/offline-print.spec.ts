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

test("footnotes and citations print offline with embedded marker symbols", async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  await openBook(page);
  await expect(page.locator("#offline-message")).toContainText(
    "Ready to reopen offline",
  );
  await page.getByRole("button", { name: "Create book" }).click();
  await prose(page).fill("The tide turned early.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Citations and references" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Harbour tables");
  await page.getByRole("button", { name: "Add citation" }).click();
  await page.getByRole("button", { name: "Back to writing" }).click();
  await prose(page).focus();
  await page.keyboard.press("End");
  await page.locator("#footnote-button").click();
  await page.getByLabel("Footnote text", { exact: true }).fill("Low water");
  await page.getByRole("button", { name: "Save footnote" }).click();
  await page.locator("#cite-button").click();
  await page.getByRole("button", { name: "Insert citation" }).click();
  // The second marker prints as a dagger, which only the marker font draws.
  await page.getByRole("radio", { name: "Symbols (*, †, ‡, §)" }).check();
  await expect(page.getByRole("status")).toHaveText("Saved");

  await context.setOffline(true);
  await page.getByRole("link", { name: "Print and PDF" }).click();
  await expect(page.locator(".print-activity")).toContainText("PDF ready", {
    timeout: 90_000,
  });
  const button = page.getByRole("button", {
    name: "Download PDF",
    exact: true,
  });
  await expect(button).toBeEnabled();
  const downloading = page.waitForEvent("download");
  await button.click();
  const path = await (await downloading).path();
  if (!path) throw new Error("The PDF download is unavailable.");
  const bytes = (await readFile(path)).toString("latin1");
  expect(bytes.startsWith("%PDF-")).toBe(true);
  expect(bytes).toContain("NotoSerif");
  expect(bytes).toContain("LiberationSans");
});
