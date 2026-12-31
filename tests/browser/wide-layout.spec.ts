import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

type Box = { x: number; y: number; width: number; height: number };

async function layoutAt(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  const box = async (selector: string): Promise<Box> => {
    const found = await page.locator(selector).boundingBox();
    if (!found) throw new Error(`${selector} is not displayed`);
    return found;
  };
  return {
    page: await box("main"),
    editor: await box("#editor-region"),
    text: await box(".ProseMirror"),
    notes: await box("#notes-region"),
    chapters: await box("#chapter-organization"),
    side: await box(".writing-side"),
    details: await box("#book-details"),
  };
}
const right = (box: Box) => box.x + box.width;
const bottom = (box: Box) => box.y + box.height;

test("wide screens put notes and chapters beside text of the same width", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");

  const phone = await layoutAt(page, 360);
  expect(phone.notes.y).toBeGreaterThanOrEqual(bottom(phone.editor));
  expect(phone.chapters.y).toBeGreaterThanOrEqual(bottom(phone.notes));
  expect(phone.details.y).toBeGreaterThanOrEqual(bottom(phone.chapters));

  const tablet = await layoutAt(page, 1024);
  const wide = await layoutAt(page, 1440);
  for (const layout of [tablet, wide]) {
    expect(layout.notes.x).toBeGreaterThanOrEqual(right(layout.editor));
    expect(layout.chapters.x).toBe(layout.notes.x);
    expect(layout.chapters.y).toBeGreaterThanOrEqual(bottom(layout.notes));
    // The side column may scroll inside its own frame; details follow it.
    expect(layout.details.y).toBeGreaterThanOrEqual(
      Math.max(bottom(layout.editor), bottom(layout.side)),
    );
  }
  // The page widens to 72rem, and the room goes to the side column.
  expect(tablet.page.width).toBe(896);
  expect(wide.page.width).toBe(1152);
  expect(wide.notes.width).toBeGreaterThan(tablet.notes.width * 1.5);
  // The manuscript keeps its line length.
  expect(wide.text.width).toBe(tablet.text.width);
  expect(wide.editor.width).toBe(tablet.editor.width);
});

test("keyboard order follows the columns: text, notes, chapters, then details", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.setViewportSize({ width: 1440, height: 900 });
  const following = await page.evaluate(() => {
    const [text, notes, chapters, details] = [
      "#chapter-text",
      "#notes-region",
      "#chapter-organization",
      "#book-details",
    ].map((selector) => document.querySelector(selector));
    const before = (a?: Element | null, b?: Element | null) =>
      !!a &&
      !!b &&
      !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return [
      before(text, notes),
      before(notes, chapters),
      before(chapters, details),
    ];
  });
  expect(following).toEqual([true, true, true]);
});
