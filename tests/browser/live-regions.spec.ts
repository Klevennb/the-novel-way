import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

/** Pages re-check storage every two seconds; idle through several checks. */
const IDLE_MS = 5_000;

/** Record each change to an announced region from now on. */
async function watchAnnouncements(page: Page) {
  await page.evaluate(() => {
    const changes: string[] = [];
    Object.assign(window, { announced: changes });
    const regions = document.querySelectorAll<HTMLElement>(
      '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"]',
    );
    for (const region of regions)
      new MutationObserver(() =>
        changes.push(region.textContent ?? ""),
      ).observe(region, {
        childList: true,
        characterData: true,
        subtree: true,
      });
  });
}
const announced = (page: Page) =>
  page.evaluate(() =>
    "announced" in window ? (window.announced as string[]) : [],
  );
async function expectQuietWhileIdle(page: Page) {
  await watchAnnouncements(page);
  await page.waitForTimeout(IDLE_MS);
  expect(await announced(page)).toEqual([]);
}

test("idle pages never repeat their announcements", async ({ page }) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await page.getByLabel("Chapter text", { exact: true }).fill("One two three");
  await page.getByLabel("Goal target words", { exact: true }).fill("100");
  await page.getByLabel("Goal start date", { exact: true }).fill("2020-01-01");
  await page.getByLabel("Goal end date", { exact: true }).fill("2099-12-31");
  await page
    .getByRole("button", { name: "Save writing goal", exact: true })
    .click();
  await expect(page.locator("#save-status")).toHaveText("Saved");
  const summary = page.locator("[data-goal-summary]");
  await expect(summary).toContainText("97 words remain.");
  await expectQuietWhileIdle(page);

  // Unsaved form text is mentioned once, not on every check.
  await page.getByLabel("Book title", { exact: true }).fill("Harbour");
  await page.getByLabel("Goal target words", { exact: true }).fill("200");
  await expect(
    page.getByText("Book details have unsaved changes."),
  ).toBeVisible();
  await expectQuietWhileIdle(page);

  // A real change is still announced.
  await page
    .getByRole("button", { name: "Save writing goal", exact: true })
    .click();
  await expect(summary).toContainText("197 words remain.");
  expect(await announced(page)).toContain(await summary.textContent());
  await page
    .getByRole("button", { name: "Save book details", exact: true })
    .click();
  await expect(page.locator("#save-status")).toHaveText("Saved");

  await page
    .getByRole("link", { name: "Writing progress", exact: true })
    .click();
  await expect(page.locator("#progress-total")).toHaveText("3");
  // Page counting finishing is news; once counted, the page stays quiet.
  await expect(page.locator("#progress-pages")).toHaveAttribute(
    "data-state",
    "current",
    { timeout: 120_000 },
  );
  await expectQuietWhileIdle(page);

  await page.getByRole("link", { name: "Read book", exact: true }).click();
  await expect(page.getByText("One two three")).toBeVisible();
  await expectQuietWhileIdle(page);

  await page.goBack();
  await page.getByRole("link", { name: "Write", exact: true }).click();
  await page.getByRole("link", { name: "Print and PDF", exact: true }).click();
  // The PDF becoming ready is news; once ready, the page stays quiet.
  await expect(page.locator(".print-activity")).toContainText("PDF ready", {
    timeout: 120_000,
  });
  await expectQuietWhileIdle(page);

  await page.goBack();
  await page.getByRole("link", { name: "Beta Reading", exact: true }).click();
  await expect(page.locator("#round-summary")).toHaveText(
    "Readers would receive 1 chapter, 3 words.",
  );
  await expectQuietWhileIdle(page);

  await page.goto("/trash.html");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectQuietWhileIdle(page);

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectQuietWhileIdle(page);
});
