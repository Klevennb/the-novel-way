import { test, expect } from "./fixtures";

test("the loaded production harness generates and reads a PDF and saves a fixture offline", async ({
  page,
  context,
}) => {
  // Offline application startup is ticket 07; this gate tests bundled print resources.
  await page.goto("/");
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
