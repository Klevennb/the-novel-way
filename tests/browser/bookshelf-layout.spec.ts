import type { Locator, Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import { pngFile } from "./transfer-helpers";

/** Touch targets must stay at least this tall and wide (WCAG 2.5.5). */
const TOUCH_TARGET_PX = 44;
/** Sub-pixel rounding allowed when comparing tile boxes. */
const TOLERANCE_PX = 1;
const LONG_TITLE =
  "The Extraordinarily Long and Winding Account of a Lighthouse Keeper";

async function addNovel(page: Page, title: string, prose = "", cover = false) {
  await page.goto("/setup.html");
  await page.getByLabel("Book title", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  if (prose) await page.getByLabel("Chapter text", { exact: true }).fill(prose);
  if (cover) {
    await page.locator("#book-cover").setInputFiles(pngFile());
    await expect(
      page.getByRole("img", { name: "Current book cover" }),
    ).toBeVisible();
  }
  await expect(page.getByRole("status")).toHaveText("Saved");
}

async function seedShelf(page: Page) {
  await addNovel(page, "Harbor Lights", "One two three four five");
  await addNovel(page, LONG_TITLE, "A short opening line.");
  await addNovel(page, "Covered", "", true);
  await addNovel(page, "Cedar Ridge");
  await addNovel(page, "Salt");
  await page.goto("/");
  await expect(page.locator("#shelf strong")).toHaveCount(5);
  await expect(page.locator("#shelf strong img")).toBeVisible();
}

/** Every cover-sized tile, the Start New Novel tile first. */
const tiles = (page: Page) => page.locator("#shelf .new-cover, #shelf strong");

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (!bounds) throw new Error("Expected a rendered element");
  return bounds;
}

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/** Text rectangles of each titled cover, measured from its text alone. */
function titleTextBoxes(page: Page) {
  return page.locator("#shelf strong").evaluateAll((covers) =>
    covers.map((cover) => {
      // A custom cover's image fills the tile; its title is the overlay text.
      const range = document.createRange();
      range.selectNodeContents(cover.querySelector("span") ?? cover);
      const text = range.getBoundingClientRect();
      const frame = cover.getBoundingClientRect();
      return {
        text: { x: text.x, y: text.y, width: text.width, height: text.height },
        inside:
          text.left >= frame.left &&
          text.right <= frame.right &&
          text.top >= frame.top &&
          text.bottom <= frame.bottom,
      };
    }),
  );
}

async function columnCount(page: Page) {
  const lefts = await tiles(page).evaluateAll((elements) =>
    elements.map((element) => Math.round(element.getBoundingClientRect().x)),
  );
  return new Set(lefts).size;
}

async function expectUniformTiles(page: Page) {
  const boxes = await Promise.all((await tiles(page).all()).map(box));
  const [first] = boxes;
  if (!first) throw new Error("Expected shelf tiles");
  for (const tile of boxes) {
    expect(Math.abs(tile.width - first.width)).toBeLessThanOrEqual(
      TOLERANCE_PX,
    );
    expect(Math.abs(tile.height - first.height)).toBeLessThanOrEqual(
      TOLERANCE_PX,
    );
  }
  // Upright covers, taller than they are wide.
  expect(first.height).toBeGreaterThan(first.width);
}

async function expectTitlesClearOfMenus(page: Page) {
  const titles = await titleTextBoxes(page);
  const menus = await Promise.all(
    (await page.locator(".card-menu > button").all()).map(box),
  );
  for (const [index, title] of titles.entries()) {
    expect(title.inside).toBe(true);
    const menu = menus[index];
    if (menu) expect(overlaps(title.text, menu)).toBe(false);
  }
}

async function expectTouchTargets(page: Page) {
  const controls = page.locator(
    "#shelf-search, #import-novel, #open-trash, .card-menu > button",
  );
  for (const control of await controls.all()) {
    const bounds = await box(control);
    expect(bounds.height).toBeGreaterThanOrEqual(
      TOUCH_TARGET_PX - TOLERANCE_PX,
    );
    if (!(await control.evaluate((element) => element.id === "shelf-search")))
      expect(bounds.width).toBeGreaterThanOrEqual(
        TOUCH_TARGET_PX - TOLERANCE_PX,
      );
  }
}

const scrollWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

test("the shelf keeps uniform upright covers, clear titles and usable controls from desktop to phone", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await seedShelf(page);
  await expect(page.locator("#shelf a").first()).toHaveText(/Start New Novel/);
  // The caption beneath repeats the title for sight only.
  await expect(
    page.getByRole("link", { name: /^Harbor Lights 5 words/ }),
  ).toBeVisible();
  expect(await columnCount(page)).toBeGreaterThanOrEqual(5);
  await expectUniformTiles(page);
  await expectTitlesClearOfMenus(page);
  await expectTouchTargets(page);
  await page.screenshot({
    path: testInfo.outputPath("bookshelf-desktop.png"),
    fullPage: true,
  });

  await page.setViewportSize({ width: 360, height: 740 });
  expect(await columnCount(page)).toBe(2);
  expect(await scrollWidth(page)).toBeLessThanOrEqual(360);
  await expectUniformTiles(page);
  await expectTitlesClearOfMenus(page);
  await expectTouchTargets(page);
  await page.screenshot({
    path: testInfo.outputPath("bookshelf-phone.png"),
    fullPage: true,
  });

  // Text doubled by browser zoom still reflows without horizontal scrolling.
  await page.setViewportSize({ width: 640, height: 900 });
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  expect(await scrollWidth(page)).toBeLessThanOrEqual(640);
  await expectTitlesClearOfMenus(page);
});

test("an open card menu and keyboard focus stay visible on the restyled shelf", async ({
  page,
}, testInfo) => {
  await addNovel(page, "Harbor Lights", "One two three");
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Actions for Harbor Lights" });
  await menu.focus();
  await page.keyboard.press("Enter");
  const trash = page.getByRole("button", { name: "Move to Trash" });
  await expect(trash).toBeVisible();
  const outline = await menu.evaluate(
    (element) => getComputedStyle(element).outlineStyle,
  );
  expect(outline).not.toBe("none");
  await page.screenshot({ path: testInfo.outputPath("bookshelf-menu.png") });
});
