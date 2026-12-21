import { test, expect } from "./fixtures";
import { prose, startBook } from "./transfer-helpers";
import { moveToTrash, shelfTitles } from "./trash-helpers";

test("a novel can be moved to Trash and restored on a never-opened Trash page without a network", async ({
  page,
  context,
}) => {
  await startBook(page);
  await expect(page.locator("#offline-message")).toContainText(
    "Ready to reopen offline",
  );
  await page.getByRole("link", { name: "Bookshelf" }).first().click();
  await expect(shelfTitles(page)).toHaveText(["My book"]);
  await context.setOffline(true);
  await moveToTrash(page, "My book");
  await expect(shelfTitles(page)).toHaveCount(0);
  await page.getByRole("link", { name: "Open Trash" }).click();
  await expect(page.locator("#trash li")).toContainText("My book");
  await page.getByRole("button", { name: "Restore My book" }).click();
  await page.getByRole("link", { name: "Open novel" }).click();
  await expect(prose(page)).toContainText("First paragraph.");
  await expect(prose(page)).toBeEditable();
});
