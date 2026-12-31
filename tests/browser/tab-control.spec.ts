import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";
import { moveToTrash, shelfTitles, storedEntry } from "./trash-helpers";

const release = (page: Page) =>
  page.getByRole("button", { name: "Release editing control", exact: true });
const access = (page: Page) => page.locator("#access-notice");
/** More than one refresh of editing control (every 2 seconds). */
const AFTER_A_REFRESH_MS = 2_500;

async function createBook(page: Page) {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill("Written in one tab.");
  await expect(page.locator("#save-status")).toHaveText("Saved");
}

test("with one tab open, release is not offered, and the Bookshelf link still hands control back", async ({
  page,
}) => {
  await createBook(page);
  await expect(access(page)).toHaveAttribute("data-access", "editable");
  await page.waitForTimeout(AFTER_A_REFRESH_MS);
  await expect(release(page)).toBeHidden();
  const entry = new URL(page.url()).searchParams.get("entry");
  if (!entry) throw new Error("The writing page names no entry");
  const title = (await page.locator("h1").textContent()) ?? "";

  await page.getByRole("link", { name: "Bookshelf" }).first().click();
  await expect(shelfTitles(page)).toHaveText([title]);
  // Handed back on purpose, not merely left by a page that is gone.
  expect((await storedEntry(page, entry)).control).toMatchObject({
    owner: null,
  });
  await moveToTrash(page, title);
  await expect(shelfTitles(page)).toHaveCount(0);
});

test("release is offered while another tab has the book open, and goes when it closes", async ({
  page,
  context,
}) => {
  await createBook(page);
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(access(second)).toHaveAttribute("data-access", "read-only");
  // The read-only tab takes control instead; it never offers release.
  await expect(release(second)).toBeHidden();
  await expect(release(page)).toBeVisible();

  await second.close();
  await expect(release(page)).toBeHidden();
});

test("taking control asks to write in this tab, and the other tab becomes read-only", async ({
  page,
  context,
}) => {
  await createBook(page);
  const second = await context.newPage();
  await second.goto(page.url());
  await second
    .getByRole("button", { name: "Take editing control", exact: true })
    .click();
  const dialog = second.getByRole("dialog", { name: "Write in this tab?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("The other tab will become read-only.");
  await expect(dialog).not.toContainText(/owner|revision/i);
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();

  await dialog
    .getByRole("button", { name: "Write in this tab", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(prose(second)).toBeFocused();
  await expect(access(second)).toHaveAttribute("data-access", "editable");
  await expect(access(page)).toHaveAttribute("data-access", "read-only");
  // The first tab, now read-only, is the other tab: the new one may release.
  await expect(release(second)).toBeVisible();
  await expect(release(page)).toBeHidden();
});
