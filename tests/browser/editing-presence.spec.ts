import type { BrowserContext, Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";
import { moveToTrash, shelfTitles } from "./trash-helpers";

const access = (page: Page) => page.locator("#access-notice");
const editable = (page: Page) =>
  expect(access(page)).toHaveAttribute("data-access", "editable");
const readOnly = (page: Page) =>
  expect(access(page)).toHaveAttribute("data-access", "read-only");

async function writeAndSave(page: Page, text: string) {
  await prose(page).fill(text);
  await expect(page.locator("#save-status")).toHaveText("Saved");
}
/** A book written in a tab that is then closed without the Bookshelf link. */
async function closedWritingTab(context: BrowserContext) {
  const first = await context.newPage();
  await openBook(first);
  await first.getByRole("button", { name: "Create book", exact: true }).click();
  await writeAndSave(first, "Left open when the tab closed.");
  const url = first.url();
  const title = await first.locator("h1").textContent();
  await first.close();
  return { url, title: title ?? "" };
}

test("closing the writing tab leaves the book editable on reopening", async ({
  context,
}) => {
  const { url } = await closedWritingTab(context);
  const again = await context.newPage();
  await again.goto(url);
  await editable(again);
  await expect(prose(again)).toHaveText("Left open when the tab closed.");
  await writeAndSave(again, "Written after reopening.");
});

test("reloading or leaving through the address bar keeps editing control", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await writeAndSave(page, "Kept through a reload.");
  for (let round = 0; round < 3; round++) {
    await page.reload();
    await editable(page);
  }
  const url = page.url();
  await page.goto(new URL("/reader.html", url).href);
  await page.goto(url);
  await editable(page);
  await writeAndSave(page, "Kept through a reload and a visit elsewhere.");
});

test("a read-only tab takes over when the editing tab closes", async ({
  context,
}) => {
  const first = await context.newPage();
  await openBook(first);
  await first.getByRole("button", { name: "Create book", exact: true }).click();
  await writeAndSave(first, "Written in the first tab.");
  const second = await context.newPage();
  await second.goto(first.url());
  await readOnly(second);
  // A second tab never takes control from a tab that is still open.
  await second.waitForTimeout(2_500);
  await readOnly(second);
  await first.close();
  await editable(second);
  await writeAndSave(second, "Written in the second tab.");
});

test("two tabs opening the same book together end with one editor", async ({
  context,
}) => {
  const { url } = await closedWritingTab(context);
  const [one, two] = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all([one.goto(url), two.goto(url)]);
  await expect(prose(one)).toBeVisible();
  await expect(prose(two)).toBeVisible();
  const states = await Promise.all(
    [one, two].map((page) => access(page).getAttribute("data-access")),
  );
  expect(states.sort()).toEqual(["editable", "read-only"]);
});

test("a book left open in a closed tab can be moved to Trash", async ({
  context,
}) => {
  const { title } = await closedWritingTab(context);
  const shelf = await context.newPage();
  await shelf.goto("/");
  await expect(shelfTitles(shelf)).toHaveText([title]);
  await moveToTrash(shelf, title);
  await expect(shelfTitles(shelf)).toHaveCount(0);
});
