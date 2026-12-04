import { test, expect } from "./fixtures";

test("the loaded writing app commits canonical prose and activity without a network", async ({
  page,
  context,
}) => {
  await page.goto("/writing.html");
  await expect(page.locator('script[src="/@vite/client"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text" }),
  ).toBeVisible();
  await context.setOffline(true);
  await page
    .getByRole("textbox", { name: "Chapter text" })
    .fill("Writing while offline.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download recovery copy" }).click();
  expect((await download).suggestedFilename()).toBe(
    "the-novel-way-recovery.json",
  );
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Chapter text" })).toHaveValue(
    "Writing while offline.",
  );
});

test("the loaded production harness generates and reads a PDF and saves a fixture offline", async ({
  page,
  context,
}) => {
  // Offline application startup is ticket 07; this gate tests bundled print resources.
  await page.goto("/");
  await expect(page.locator('script[src="/@vite/client"]')).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Generate sample PDF", exact: true }),
  ).toBeVisible();
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "Generate sample PDF", exact: true })
    .click();
  await expect(page.locator("#pdf-status")).toContainText("Page 1 of");
  await expect(page.locator(".textLayer").first()).toContainText("Lantern");
  await page.getByRole("button", { name: "Run storage demonstration" }).click();
  await expect(page.locator("#storage pre")).toContainText("Restored fixture");
});
