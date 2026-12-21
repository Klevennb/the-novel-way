import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { takeControlIfNeeded } from "./release-helpers";

const searchbox = (page: Page) =>
  page.getByRole("searchbox", { name: "Search novels by title or author" });
const titles = (page: Page) => page.locator("#shelf a:not(.new) strong");
const shelfStatus = (page: Page) => page.locator("#shelf-status");

async function addNovel(page: Page, title: string, author = "") {
  await page.goto("/setup.html");
  await page.getByLabel("Book title", { exact: true }).fill(title);
  if (author)
    await page
      .getByLabel("Author name (optional)", { exact: true })
      .fill(author);
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
}

test("search filters titles and authors in recency order without reading manuscripts", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (key) {
      const forbidden = (window as { forbidDataReads?: boolean })
        .forbidDataReads;
      if (forbidden && (this.name === "books" || this.name === "assets"))
        throw new Error("Unexpected data read");
      return get.call(this, key);
    };
  });
  await addNovel(page, "River Song", "Ada Lane");
  await addNovel(page, "Mountain", "Riverside Press");
  await addNovel(page, "Harbor");
  await page.goto("/");
  await expect(titles(page)).toHaveText(["Harbor", "Mountain", "River Song"]);
  await page.evaluate(() => {
    (window as { forbidDataReads?: boolean }).forbidDataReads = true;
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await searchbox(page).fill("RIVER");
  await expect(titles(page)).toHaveText(["Mountain", "River Song"]);
  await expect(page.locator("#shelf a").first()).toHaveText(/Start New Novel/);
  await expect(shelfStatus(page)).toHaveText("2 novels match “RIVER”.");
  await expect(searchbox(page)).toBeFocused();
  await expect(page.locator("#shelf")).not.toHaveAttribute("aria-live");

  await searchbox(page).fill("  ada   LANE ");
  await expect(titles(page)).toHaveText(["River Song"]);
  await expect(shelfStatus(page)).toHaveText("1 novel matches “ada   LANE”.");

  // Import, Trash and creation remain reachable while filtering.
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
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: /River Song/ })).toBeFocused();

  await searchbox(page).fill("zebra");
  await expect(titles(page)).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Start New Novel" }),
  ).toBeVisible();
  await expect(page.getByText("No novels match “zebra”.")).toBeVisible();
  await expect(shelfStatus(page)).toHaveText("No novels match “zebra”.");
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(searchbox(page)).toHaveValue("");
  await expect(searchbox(page)).toBeFocused();
  await expect(titles(page)).toHaveText(["Harbor", "Mountain", "River Song"]);
  await expect(shelfStatus(page)).toHaveText("Showing all 3 novels");
  expect(errors).toEqual([]);
});

test("search and cards stay usable on a narrow screen", async ({ page }) => {
  await addNovel(page, "A very long novel title that must wrap on a phone");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await searchbox(page).fill("phone");
  await expect(titles(page)).toHaveCount(1);
  const box = await searchbox(page).boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page.getByRole("link", { name: /very long novel/ }).click();
  await expect(
    page.getByRole("textbox", { name: "Chapter text", exact: true }),
  ).toBeVisible();
});

test("changes from another tab refresh a filtered shelf without reloading or moving focus", async ({
  page,
  context,
}) => {
  await addNovel(page, "River Song", "Ada Lane");
  await addNovel(page, "Mountain");
  await page.goto("/");
  await page.evaluate(() => {
    (window as { notReloaded?: boolean }).notReloaded = true;
  });
  await searchbox(page).fill("ada");
  await expect(titles(page)).toHaveText(["River Song"]);
  const river = page.getByRole("link", { name: /River Song/ });
  await river.focus();

  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("link", { name: /Mountain/ }).click();
  // The first page created Mountain and may still hold editing control.
  await takeControlIfNeeded(other);
  await other
    .getByLabel("Author name (optional)", { exact: true })
    .fill("Ada Byron");
  await other.getByRole("button", { name: "Save book details" }).click();
  await other
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Two words");
  await expect(other.getByRole("status")).toHaveText("Saved");

  // Opened most recently, Mountain now matches by author and leads.
  await expect(titles(page)).toHaveText(["Mountain", "River Song"]);
  await expect(page.getByRole("link", { name: /Mountain/ })).toContainText(
    "2 words",
  );
  await expect(shelfStatus(page)).toHaveText("2 novels match “ada”.");
  await expect(river).toBeFocused();

  await addNovel(other, "Ada’s Garden");
  await expect(titles(page)).toHaveText([
    "Ada’s Garden",
    "Mountain",
    "River Song",
  ]);
  await other.getByLabel("Book title", { exact: true }).fill("Orchard");
  await other.getByRole("button", { name: "Save book details" }).click();
  await expect(titles(page)).toHaveText(["Mountain", "River Song"]);
  await expect(searchbox(page)).toHaveValue("ada");
  expect(
    await page.evaluate(
      () => (window as { notReloaded?: boolean }).notReloaded,
    ),
  ).toBe(true);
});

test("a failed background refresh keeps the loaded cards searchable and recovers", async ({
  page,
}) => {
  await addNovel(page, "Lighthouse", "Ada Lane");
  await page.goto("/");
  await expect(titles(page)).toHaveText(["Lighthouse"]);
  await page.evaluate(() => {
    const open = IDBFactory.prototype.open;
    (window as { restoreOpen?: () => void }).restoreOpen = () => {
      IDBFactory.prototype.open = open;
    };
    IDBFactory.prototype.open = function () {
      throw new DOMException("Storage disabled", "SecurityError");
    };
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.getByRole("alert")).toContainText(
    "Could not refresh your library",
  );
  await searchbox(page).fill("lane");
  await expect(titles(page)).toHaveText(["Lighthouse"]);
  await page.evaluate(() => {
    (window as { restoreOpen?: () => void }).restoreOpen?.();
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(titles(page)).toHaveText(["Lighthouse"]);
});
