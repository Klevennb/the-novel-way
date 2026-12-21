import { test, expect } from "./fixtures";
import { installLibraryHelpers } from "./library-fixtures";

test("keyboard setup and safe return to the shelf preserve pending prose", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "My Novels" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Start New Novel" }),
  ).toBeVisible();
  // Search, import, Trash and creation are reachable in visual order.
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("searchbox", { name: "Search novels by title or author" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Import novel" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Trash", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Start New Novel" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Create book" }).click();
  const editor = page.getByRole("textbox", {
    name: "Chapter text",
    exact: true,
  });
  await editor.fill("One two three");
  const url = page.url();
  await page.getByRole("link", { name: "Bookshelf" }).click();
  const card = page.getByRole("link", { name: /3 words/ });
  await expect(card).toBeVisible();
  await card.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(url);
  await expect(editor).toHaveText("One two three");
});

test("legacy migration preserves the head and recovery, and opening changes only recency in the catalog", async ({
  page,
}) => {
  await installLibraryHelpers(page);
  await page.goto("/experiments.html");
  const dump = () =>
    page.evaluate(() => window.libraryTest.dump("the-novel-way-writing"));
  await page.evaluate(() =>
    window.libraryTest.seedLegacyLayout("the-novel-way-writing", {
      unknownRecord: false,
    }),
  );
  const before = await dump();
  await page.goto("/");
  const card = page.getByRole("link", { name: /Current book/ });
  await expect(card).toContainText("Last edited date unavailable");
  await expect(page.locator("#shelf a:not(.new)")).toHaveCount(1);
  const migrated = await dump();
  for (const store of ["books", "control", "recovery", "stages"])
    expect(migrated.stores[store]).toEqual(before.stores[store]);
  await card.click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toBeVisible();
  const opened = await dump();
  expect(opened.stores.library?.[0]).toEqual({
    ...migrated.stores.library?.[0],
    lastOpenedAt: expect.any(String),
  });
});

test("unselected views return home and a missing entry offers recovery", async ({
  page,
}) => {
  for (const view of ["reader", "print", "progress", "writing"]) {
    await page.goto("/" + view + ".html");
    await expect(
      page.getByRole("link", { name: "Start New Novel" }),
    ).toBeVisible();
  }
  await page.goto("/writing.html?entry=missing");
  await expect(
    page.getByRole("heading", { name: "This novel is not in your library" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Bookshelf", exact: true }).click();
  await expect(page.getByRole("heading", { name: "My Novels" })).toBeVisible();
});

test("a damaged catalog row cannot hide another card or force a manuscript read", async ({
  page,
}) => {
  await page.goto("/experiments.html");
  await page.evaluate(async () => {
    const path = "/tests/browser/entry-fixtures.ts";
    const { seedPageEntries }: typeof import("./entry-fixtures") = await import(
      path
    );
    await seedPageEntries();
    const databasePath = "/src/platform/browser/writing-database.ts";
    const {
      WritingDatabase,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(databasePath);
    const db = new WritingDatabase("the-novel-way-writing");
    await db.library.put({ id: "entry-a", payload: { version: 999 } });
    db.close();
  });
  await page.addInitScript(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (key) {
      if (this.name === "books" || this.name === "assets")
        throw new Error("Unexpected data read");
      return get.call(this, key);
    };
  });
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: /Second.*3 words/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Novel unavailable/ }),
  ).toHaveAttribute("href", "/writing.html?entry=entry-a");
});

test("the shelf counts only manuscript words and caps the goal at 100%", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Start New Novel" }).click();
  await page.getByRole("button", { name: "Create book" }).click();
  await page.getByLabel("Goal target words", { exact: true }).fill("2");
  await page.getByLabel("Goal start date", { exact: true }).fill("2026-12-01");
  await page.getByLabel("Goal end date", { exact: true }).fill("2026-12-31");
  await page
    .getByRole("button", { name: "Save writing goal", exact: true })
    .click();
  await page.getByLabel("Chapter text", { exact: true }).fill("One two three");
  await page
    .getByRole("button", { name: "Add chapter note", exact: true })
    .click();
  await page.getByLabel("Note text", { exact: true }).fill("Private note");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(page.locator("#shelf a:not(.new)")).toContainText(
    "3 words · 100% of goal",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
});

test("a storage failure offers a diagnostic and a working retry", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function () {
      IDBFactory.prototype.open = open;
      throw new DOMException("Storage disabled", "SecurityError");
    };
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText(
    "Could not open your library",
  );
  await expect(
    page.getByRole("button", { name: "Download storage diagnostic" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(
    page.getByRole("link", { name: "Start New Novel" }),
  ).toBeVisible();
});

test("a stale first setup cannot select the book created in another tab", async ({
  page,
  context,
}) => {
  await page.goto("/writing.html?setup=first");
  await page
    .getByLabel("Book title", { exact: true })
    .fill("Uncommitted title");
  const other = await context.newPage();
  await other.goto("/writing.html?setup=first");
  await other.getByRole("button", { name: "Create book" }).click();
  await expect(other.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(page.getByText(/Could not create the book/)).toBeVisible();
  await expect(page.getByLabel("Book title", { exact: true })).toHaveValue(
    "Uncommitted title",
  );
  await expect(page.getByLabel("Chapter text", { exact: true })).toHaveCount(0);
});
