import { test, expect } from "./fixtures";
import { startBook, pngFile } from "./transfer-helpers";

test("a cover can be added and shown on another shelf without a network", async ({
  page,
  context,
}) => {
  await startBook(page);
  const shelf = await context.newPage();
  await shelf.goto("/");
  await expect(shelf.locator("#shelf strong")).toHaveText("My book");
  await context.setOffline(true);
  await page.getByLabel(/Upload cover/).setInputFiles(pngFile("offline.png"));
  await expect(
    page.getByRole("img", { name: "Current book cover" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(shelf.locator("#shelf strong img")).toBeVisible();
  await expect(shelf.getByRole("link", { name: /My book/ })).toBeVisible();
});
