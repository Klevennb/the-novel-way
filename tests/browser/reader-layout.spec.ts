import { openBook } from "./book-navigation";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import {
  bookWith,
  chapter,
  longChapter,
  paragraph,
  seedBook,
  storedBook,
  storedReading,
} from "./reader-fixtures";

const LONG_WORD =
  "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch".repeat(3);
const LONG_TITLE = `The extraordinarily long chapter title that keeps going ${LONG_WORD}`;
const longBook = () =>
  bookWith(
    [
      chapter("c1", LONG_TITLE, [
        paragraph("p1", `A word that will not fit: ${LONG_WORD}.`),
        paragraph("p2", "Ordinary words follow it."),
      ]),
      longChapter("c2", "Second", 4),
      chapter("c3", "Empty", []),
    ],
    (book) => {
      book.title = `A book whose title is also long ${LONG_WORD}`;
    },
  );

/** Nothing on the page reaches past the viewport's right edge. */
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
/** Visible interactive controls smaller than a 44-pixel touch target. */
const smallTargets = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("button, a, input, select")]
      .filter((item) => item.checkVisibility())
      .filter((item) => {
        const box = item.getBoundingClientRect();
        return box.width < 44 || box.height < 44;
      })
      .map((item) => item.textContent || item.getAttribute("name")),
  );

for (const width of [360, 390, 768]) {
  test(`at ${width} pixels, contents open in an accessible drawer without overflow`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 740 });
    await seedBook(page, longBook());
    await openBook(page, "reader");
    await expect(page.getByRole("heading", { level: 2 })).toContainText(
      "extraordinarily long",
    );
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
    // The sidebar is replaced by the drawer at this width.
    await expect(
      page.getByRole("navigation", { name: "Contents" }),
    ).toHaveCount(0);
    const opener = page.getByRole("button", { name: "Contents" });
    await opener.focus();
    await page.keyboard.press("Enter");
    const drawer = page.getByRole("dialog", { name: "Contents" });
    await expect(drawer).toBeVisible();
    await expect(
      drawer.getByRole("button", { name: LONG_TITLE }),
    ).toBeFocused();
    expect(await smallTargets(page)).toEqual([]);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(opener).toBeFocused();
    await opener.click();
    await drawer.getByRole("button", { name: "Second" }).click();
    await expect(drawer).toBeHidden();
    await expect(
      page.getByRole("heading", { level: 2, name: "Second" }),
    ).toBeFocused();
    await opener.click();
    await drawer.getByRole("button", { name: "Close contents" }).click();
    await expect(opener).toBeFocused();
  });
}

for (const width of [1024, 1440]) {
  test(`at ${width} pixels, contents stay beside the chapter`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await seedBook(page, longBook());
    await openBook(page, "reader");
    const contents = page.getByRole("navigation", { name: "Contents" });
    await expect(contents).toBeVisible();
    // The sidebar shell appears before the stored chapter has loaded.
    await expect(page.locator(".reader-text")).toBeVisible();
    await expect(page.getByRole("button", { name: "Contents" })).toBeHidden();
    await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
    const [side, text] = await Promise.all([
      contents.boundingBox(),
      page.locator(".reader-text").boundingBox(),
    ]);
    if (!side || !text) throw new Error("Missing sidebar or chapter layout");
    expect(side.x + side.width).toBeLessThanOrEqual(text.x);
    await contents.getByRole("button", { name: "Empty (no text yet)" }).click();
    await expect(
      page.getByRole("heading", { level: 2, name: "Empty" }),
    ).toBeFocused();
  });
}

test("larger browser text scales the reader without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await seedBook(page, longBook());
  await openBook(page, "reader");
  const size = () =>
    page
      .locator('.reader-text [data-block-id="p2"]')
      .evaluate((item) => parseFloat(getComputedStyle(item).fontSize));
  const normal = await size();
  await page.addStyleTag({ content: "html { font-size: 200%; }" });
  await expect.poll(size).toBeCloseTo(normal * 2, 0);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Contents" }).click();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test("reading settings change typography only, apart from writing and the book", async ({
  page,
}) => {
  const saved = bookWith([longChapter("c1", "Arrival", 6)]);
  await seedBook(page, saved);
  const before = await storedBook(page);
  await openBook(page, "reader");
  const prose = page.locator('.reader-text [data-block-id="c1-p1"]');
  const text = await prose.textContent();
  const style = () =>
    prose.evaluate((item) => {
      const computed = getComputedStyle(item);
      return {
        size: computed.fontSize,
        family: computed.fontFamily,
        lineHeight: computed.lineHeight,
      };
    });
  await expect.poll(style).toMatchObject({ size: "20px" });
  const opener = page.getByRole("button", { name: "Reading settings" });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Reading settings" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Font").selectOption("sans");
  await dialog.getByLabel("Text size (px)").fill("28");
  await dialog.getByLabel("Line spacing").fill("2");
  await dialog.getByLabel("Line length (em)").fill("24");
  await expect.poll(style).toMatchObject({ size: "28px", lineHeight: "56px" });
  expect((await style()).family).toMatch(/system-ui|Arial|sans/);
  await dialog.getByLabel("Text size (px)").fill("90");
  await expect(dialog.getByRole("alert")).toContainText("allowed range");
  await expect.poll(style).toMatchObject({ size: "28px" });
  await dialog.getByLabel("Text size (px)").fill("26");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(opener).toBeFocused();
  await expect
    .poll(async () => (await storedReading(page, saved.book.id))?.preferences)
    .toEqual({
      font: "sans",
      size: 26,
      lineHeight: 2,
      measure: 24,
      paragraphSpacing: 1,
    });
  expect(await prose.textContent()).toBe(text);
  // The book, including its writing preferences and revision, is unchanged.
  expect(await storedBook(page)).toEqual(before);

  await page.reload();
  await expect.poll(style).toMatchObject({ size: "26px" });
  await openBook(page);
  const writingSize = await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .evaluate((item) => getComputedStyle(item).fontSize);
  expect(writingSize).toBe("18px");

  await openBook(page, "reader");
  await opener.click();
  await dialog.getByRole("button", { name: "Reset to defaults" }).click();
  await expect.poll(style).toMatchObject({ size: "20px" });
  await expect(dialog.getByLabel("Text size (px)")).toHaveValue("20");
});

test("the writing page links to the reader through its unsaved-work guard", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Words to read.");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("link", { name: "Read book" }).click();
  await expect(page).toHaveURL(/\/reader\.html\?entry=[^#]+$/);
  await expect(page.getByRole("article")).toContainText("Words to read.");
  await page.getByRole("link", { name: "Write" }).click();
  await expect(page).toHaveURL(/\/writing\.html\?entry=[^#]+$/);
});
