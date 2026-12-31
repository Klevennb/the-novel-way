import { REMOVE_CHAPTER } from "./chapter-helpers";
import { openBook } from "./book-navigation";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

const START = Date.parse("2026-12-04T12:00:00.000Z");
const minutes = (count: number) => START + count * 60 * 1000;

async function claimIfNeeded(page: Page): Promise<void> {
  await expect(page.locator("#ownership")).toHaveText(
    /This tab controls|Read-only/,
  );
  const take = page.getByRole("button", {
    name: "Take editing control",
    exact: true,
  });
  if (await take.isVisible()) {
    await take.click();
    await page
      .getByRole("button", { name: "Write in this tab", exact: true })
      .click();
  }
}
async function write(page: Page, text: string): Promise<void> {
  await page.getByLabel("Chapter text", { exact: true }).fill(text);
  await expect(page.locator("#app").getByRole("status")).toHaveText("Saved");
}
const points = (page: Page) =>
  page.getByRole("list", { name: "Restore points, newest first" });

test("recover a chapter and a whole book from restore points, then remove a pinned point", async ({
  page,
}) => {
  await page.clock.setFixedTime(minutes(0));
  await openBook(page);
  await page.getByLabel("Book title", { exact: true }).fill("Harbour story");
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await write(page, "The first draft");
  await page.clock.setFixedTime(minutes(6));
  await write(page, "The first draft, improved");
  await expect(
    points(page)
      .getByRole("listitem")
      .filter({ hasText: "Automatic restore point" }),
  ).toHaveCount(2);
  await page.clock.setFixedTime(minutes(7));
  await write(page, "A careless rewrite");

  const improved = points(page)
    .getByRole("listitem")
    .filter({ hasText: "Automatic restore point" })
    .first();
  await expect(improved).toContainText("Kept while among the 20 newest");
  await improved.getByRole("button", { name: /^Recover a chapter:/ }).click();
  await expect(page.getByLabel("Chapter to recover")).toHaveValue(/.+/);
  await page
    .getByRole("button", { name: "Recover chapter", exact: true })
    .click();
  await expect(page.getByLabel("Chapter text", { exact: true })).toHaveText(
    "The first draft, improved",
  );
  const pinned = points(page)
    .getByRole("listitem")
    .filter({ hasText: "Saved before recovering a chapter" });
  await expect(pinned).toContainText("Pinned: kept until you remove it.");
  await expect(pinned).toContainText(
    "A careless rewrite".split(" ").length + " words",
  );

  await write(page, "Another rewrite");
  await points(page)
    .getByRole("listitem")
    .filter({ hasText: "Automatic restore point" })
    .first()
    .getByRole("button", { name: /^Restore whole book:/ })
    .click();
  await expect(page.locator("#backup-preview")).toContainText("Harbour story");
  await page
    .getByRole("button", { name: "Restore this backup", exact: true })
    .click();
  await claimIfNeeded(page);
  await expect(page.getByLabel("Chapter text", { exact: true })).toHaveText(
    "The first draft, improved",
  );
  await expect(
    points(page)
      .getByRole("listitem")
      .filter({ hasText: "Saved before a restore" }),
  ).toHaveCount(1);

  await pinned.getByRole("button", { name: /^Remove restore point:/ }).click();
  await page
    .getByRole("button", { name: "Remove restore point", exact: true })
    .click();
  await expect(pinned).toHaveCount(0);
  await expect(page.locator("#points-status")).toHaveText(
    "Restore point removed from this browser.",
  );
});

test("a day after unsaved-to-backup changes, remind gently; expired trash is removed only on request", async ({
  page,
}) => {
  await page.clock.setFixedTime(minutes(0));
  await openBook(page);
  await page.getByLabel("Book title", { exact: true }).fill("Reminder story");
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await write(page, "Words that change the book");
  await expect(page.locator("#backup-reminder")).toHaveText("");
  const notice = page.locator("#backup-notice");
  await expect(notice).toBeHidden();
  await page.getByText("Organize chapters", { exact: true }).click();
  await page.getByLabel("New chapter title", { exact: true }).fill("Doomed");
  await page
    .getByRole("button", { name: "Create chapter", exact: true })
    .click();
  await page.getByLabel("Current chapter").selectOption({ label: "Doomed" });
  await page.getByRole("button", { name: REMOVE_CHAPTER }).click();
  await expect(page.locator("#app").getByRole("status")).toHaveText("Saved");

  await page.clock.setFixedTime(minutes(25 * 60));
  await page.reload();
  await claimIfNeeded(page);
  await expect(page.locator("#backup-reminder")).toContainText(
    "no full backup download has been requested",
  );
  // The same reminder sits beside the save status, which stays in view.
  await expect(page.locator("#save-bar").locator(notice)).toHaveText(
    "Backup due. Go to backup",
  );
  await notice.getByRole("link", { name: "Go to backup" }).click();
  await expect(
    page.getByRole("button", { name: "Download full backup", exact: true }),
  ).toBeFocused();
  await expect(page.locator("#trash-summary")).toHaveText(
    "1 item in trash; 0 eligible for permanent removal.",
  );
  await expect(
    page.getByRole("button", {
      name: "Permanently remove expired trash",
      exact: true,
    }),
  ).toBeDisabled();

  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download full backup", exact: true })
    .click();
  // Named after the book and its writing day in the page's time zone.
  const day = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  expect((await download).suggestedFilename()).toBe(
    `Reminder story ${day}.novelway`,
  );
  await expect(page.locator("#backup-message")).toContainText(
    "Backup download requested",
  );
  await expect(page.locator("#backup-reminder")).toHaveText("");
  await expect(notice).toBeHidden();

  await page.clock.setFixedTime(minutes(31 * 24 * 60));
  await page.reload();
  await claimIfNeeded(page);
  await expect(page.locator("#trash-items")).toContainText("Chapter: Doomed");
  await expect(page.locator("#trash-items")).toContainText(
    "eligible for permanent removal",
  );
  await page
    .getByRole("button", {
      name: "Permanently remove expired trash",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: "Remove permanently", exact: true })
    .click();
  await expect(page.locator("#storage-status")).toHaveText(
    "1 trash item removed permanently.",
  );
  await expect(page.locator("#trash-summary")).toHaveText(
    "0 items in trash; 0 eligible for permanent removal.",
  );
  await page.reload();
  await claimIfNeeded(page);
  await page.getByText("Organize chapters", { exact: true }).click();
  await expect(page.getByText("No removed chapters.")).toBeVisible();
  await expect(page.getByLabel("Chapter text", { exact: true })).toHaveText(
    "Words that change the book",
  );
});
