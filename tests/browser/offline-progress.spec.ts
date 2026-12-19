import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("prepared progress opens for the first time offline and reflects saved edits after returning", async ({
  page,
  context,
}) => {
  await openBook(page);
  await expect(page.locator("#offline-message")).toContainText(
    "Ready to reopen offline",
  );
  await page.getByRole("button", { name: "Create book" }).click();
  const text = page.getByRole("textbox", { name: "Chapter text", exact: true });
  await text.fill("One two three four");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByLabel("Goal target words", { exact: true }).fill("100");
  await page.getByLabel("Goal start date", { exact: true }).fill("2020-01-01");
  await page.getByLabel("Goal end date", { exact: true }).fill("2099-12-31");
  await page
    .getByRole("button", { name: "Save writing goal", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await context.setOffline(true);
  await page
    .getByRole("link", { name: "Writing progress", exact: true })
    .click();
  await expect(page.locator("#progress-total")).toHaveText("4");
  await expect(page.locator("#progress-goal-pace")).toContainText(
    "suggested target: 1 word",
  );
  await expect(
    page.getByRole("img", { name: /Daily net growth/ }),
  ).toBeVisible();
  // Print page counts use bundled PDF code, fonts and workers offline.
  await expect(page.locator("#progress-pages")).toHaveAttribute(
    "data-state",
    "current",
    { timeout: 120_000 },
  );
  await expect(page.locator("#progress-pages tbody tr").last()).toHaveText(
    /Total\s*1\s*1/,
  );
  await page.getByRole("link", { name: "Write", exact: true }).click();
  await expect(text).toHaveAttribute("contenteditable", "false");
  await page
    .getByRole("button", { name: "Take editing control", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Take control", exact: true })
    .click();
  await text.fill("One two");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page
    .getByRole("link", { name: "Writing progress", exact: true })
    .click();
  await expect(page.locator("#progress-total")).toHaveText("2");
  await expect(
    page.getByRole("table", { name: "Daily growth", exact: true }),
  ).toContainText("+2");
  await page.reload();
  await expect(page.locator("#progress-total")).toHaveText("2");
  await expect(page.locator("#progress-goal-pace")).toContainText(
    "suggested target: 1 word",
  );
});
