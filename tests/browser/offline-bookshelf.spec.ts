import { test, expect } from "./fixtures";
import { offlineServer } from "./offline-server";
import { downloadFullBackup } from "./release-helpers";
import { pngFile, prose } from "./transfer-helpers";

test("a prepared shelf can back up, import, search and edit a separate copy with the server stopped", async ({
  page,
  context,
}) => {
  const server = await offlineServer();
  try {
    await page.goto(server.url);
    await expect(page.locator("#offline-message")).toContainText(
      "Ready to reopen offline",
    );
  } finally {
    // Firefox can let service-worker requests bypass offline emulation.
    await server.close();
  }
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("link", { name: "Start New Novel" }).click();
  await page.getByLabel("Book title", { exact: true }).fill("Estuary");
  await page.getByRole("button", { name: "Create book" }).click();
  await prose(page).fill("The original draft.");
  await page.getByLabel(/Upload cover/).setInputFiles(pngFile());
  await expect(
    page.getByRole("img", { name: "Current book cover" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Saved");
  const backup = await downloadFullBackup(page);
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await page.getByRole("button", { name: "Import novel" }).click();
  await page.locator("#import-dialog input").setInputFiles(backup);
  await expect(page.getByRole("dialog")).toContainText("Custom cover included");
  await page.getByText("Import as a separate copy").click();
  await expect(page.locator("#shelf strong img")).toHaveCount(2);

  const search = page.getByRole("searchbox");
  await search.fill("imported copy");
  await expect(page.locator("#shelf strong")).toHaveText([
    "Estuary (imported copy)",
  ]);
  await page.getByRole("link", { name: /Estuary \(imported copy\)/ }).click();
  await expect(prose(page)).toHaveText("The original draft.");
  await prose(page).fill("Independent revision.");
  await page.getByRole("link", { name: "Bookshelf" }).click();
  // The guarded return flushes the pending edit before navigating.
  await expect(page.locator("#shelf strong")).toHaveCount(2);
  await page.reload();
  await page.getByRole("link", { name: /^Estuary 3 words/ }).click();
  await expect(prose(page)).toHaveText("The original draft.");
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await page.getByRole("link", { name: /Estuary \(imported copy\)/ }).click();
  await expect(prose(page)).toHaveText("Independent revision.");
});
