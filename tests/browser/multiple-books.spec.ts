import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import {
  addPicture,
  expectPicturesLoaded,
  pngFile,
  prose,
} from "./transfer-helpers";
import {
  brainstorm,
  setWritingPreferences,
  takeControlIfNeeded,
} from "./release-helpers";

const shelf = (page: Page) =>
  page.getByRole("link", { name: "Bookshelf" }).click();
const create = (page: Page) =>
  page.getByRole("button", { name: "Create book" }).click();
const title = (page: Page) => page.getByLabel("Book title", { exact: true });
const saved = (page: Page) =>
  expect(page.getByRole("status")).toHaveText("Saved");
async function setup(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("link", { name: "Start New Novel" }).click();
  await expect(page).toHaveURL(/setup.html$/);
  await title(page).fill(name);
}
test("two novels resume their own edits with pictures, private material, goal and preferences", async ({
  page,
}) => {
  await setup(page, "River");
  await page.getByLabel("Light chapter outline").check();
  await page.getByLabel("Set a writing goal").check();
  await page.getByLabel("Target words").fill("4321");
  await create(page);
  const chapters = page.getByLabel("Current chapter");
  await chapters.selectOption({ label: "Chapter 3" });
  await prose(page).fill("Deep water");
  await page.getByLabel("Note text", { exact: true }).fill("River note");
  await addPicture(page, pngFile(), "River light");
  await setWritingPreferences(page);
  await brainstorm(page);
  await saved(page);
  await chapters.selectOption({ label: "Chapter 1" });
  await shelf(page);
  await expect(page.locator("#shelf a").first()).toHaveText(/Start New Novel/);
  await page.getByRole("link", { name: "Start New Novel" }).click();
  await title(page).fill("Mountain");
  await page.reload();
  await expect(title(page)).toHaveValue("Mountain");
  await create(page);
  await expect(chapters.locator("option")).toHaveCount(1);
  await expect(prose(page)).toHaveText("");
  await prose(page).fill("Rock and snow");
  await saved(page);
  await page.reload();
  await expect(prose(page)).toHaveText("Rock and snow");
  await shelf(page);
  const cards = page.locator("#shelf strong");
  await expect(cards).toHaveText(["Mountain", "River"]);
  await cards.last().click();
  await page.reload();
  await expect(prose(page)).toContainText("Deep water");
  await expectPicturesLoaded(page, 1);
  await expect(page.getByLabel("Note text", { exact: true })).toHaveValue(
    "River note",
  );
  await expect(
    page.getByLabel("Goal target words", { exact: true }),
  ).toHaveValue("4321");
  await page.getByText("Writing preferences", { exact: true }).click();
  await expect(page.getByLabel("Writing size (px)")).toHaveValue("21");
  await page
    .locator("#idea-board")
    .getByText("Idea board", { exact: true })
    .click();
  await expect(page.locator(".idea-card", { hasText: "Ada" })).toHaveCount(1);
  await shelf(page);
  await expect(cards).toHaveText(["River", "Mountain"]);
  await cards.last().click();
  await expect(prose(page)).toHaveText("Rock and snow");
  await expect(page.locator("#chapter-text figure")).toHaveCount(0);
});
test("failed additional creation rolls back every row and retry submits only once", async ({
  page,
}) => {
  await setup(page, "Original");
  await create(page);
  await prose(page).fill("Original prose");
  await saved(page);
  await shelf(page);
  await page.locator(".new").click();
  await title(page).fill("Addition");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "library")
        throw new DOMException("Full", "QuotaExceededError");
      return put.apply(this, args);
    };
  });
  await create(page);
  await expect(page.locator("#app [role=alert]")).toContainText(
    "Could not create",
  );
  await expect(title(page)).toHaveValue("Addition");
  await shelf(page);
  await expect(page.locator("#shelf strong")).toHaveText(["Original"]);
  await page.locator(".new").click();
  await expect(title(page)).toHaveValue("Addition");
  await page.locator("#app form").evaluate((form) => {
    if (form instanceof HTMLFormElement) {
      form.requestSubmit();
      form.requestSubmit();
    }
  });
  await expect(prose(page)).toHaveText("");
  await shelf(page);
  await expect(page.locator("#shelf strong")).toHaveText([
    "Addition",
    "Original",
  ]);
  await page.locator("#shelf strong").last().click();
  await expect(prose(page)).toHaveText("Original prose");
});
test("concurrent setup and edits are independent and a delayed stale save cannot follow takeover", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await Promise.all([setup(page, "Alpha"), setup(other, "Beta")]);
  await Promise.all([create(page), create(other)]);
  await Promise.all([
    prose(page).fill("Alpha text"),
    prose(other).fill("Beta text"),
  ]);
  await Promise.all([saved(page), saved(other)]);
  const next = await context.newPage();
  await next.goto(page.url());
  await expect(prose(next)).toHaveText("Alpha text");
  await expect(prose(next)).not.toBeEditable();
  await page.evaluate(async () => {
    const path = "/src/platform/browser/writing-repository.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(path);
    const save = BrowserWritingRepository.prototype.save;
    BrowserWritingRepository.prototype.save = async function (...args) {
      await new Promise<void>((resolve) =>
        window.addEventListener("resume-save", () => resolve(), { once: true }),
      );
      try {
        return await save.apply(this, args);
      } catch (error) {
        document.body.dataset.rejected = "yes";
        throw error;
      }
    };
  });
  await prose(page).fill("Late draft");
  await expect(page.getByRole("status")).toHaveText(/Saving/);
  await takeControlIfNeeded(next);
  await prose(next).fill("Winner");
  await saved(next);
  await page.evaluate(() => window.dispatchEvent(new Event("resume-save")));
  await expect(page.locator("body")).toHaveAttribute("data-rejected", "yes");
  await expect(
    page.getByLabel("Your unsaved draft", { exact: true }),
  ).toHaveValue("Late draft");
  await expect(prose(other)).toBeEditable();
  await other.reload();
  await expect(prose(other)).toHaveText("Beta text");
  await next.reload();
  await expect(prose(next)).toHaveText("Winner");
});

test("removing the last edited chapter resumes the first surviving chapter", async ({
  page,
}) => {
  await setup(page, "Survivors");
  await page.getByLabel("Light chapter outline").check();
  await create(page);
  await prose(page).fill("Beginning");
  await saved(page);
  await page.getByLabel("Current chapter").selectOption({ label: "Chapter 3" });
  await prose(page).fill("Removed text");
  await saved(page);
  await page.getByText("Organize chapters", { exact: true }).click();
  await page
    .getByRole("button", { name: "Remove chapter", exact: true })
    .click();
  await saved(page);
  await page.reload();
  await expect(prose(page)).toHaveText("Beginning");
  await expect(
    page.getByLabel("Current chapter").locator("option"),
  ).toHaveCount(5);
});

test("equal opening times sort by stable library identity after the creation tile", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  await page.evaluate(async () => {
    const fixtures = "/tests/browser/entry-fixtures.ts";
    const { seedPageEntries }: typeof import("./entry-fixtures") = await import(
      fixtures
    );
    await seedPageEntries();
    const path = "/src/platform/browser/writing-database.ts";
    const {
      WritingDatabase,
      WRITING_DATABASE_NAME,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(path);
    const db = new WritingDatabase(WRITING_DATABASE_NAME);
    await db.library
      .toCollection()
      .modify({ lastOpenedAt: "2026-12-19T10:00:00.000Z" });
    db.close();
  });
  await page.goto("/");
  await expect(page.locator("#shelf a").first()).toHaveText(/Start New Novel/);
  await expect(page.locator("#shelf strong")).toHaveText(["First", "Second"]);
});
