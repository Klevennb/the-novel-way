import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { breakBookSaves, retrySaveAfterRepair } from "./storage-failure";
import { prose } from "./transfer-helpers";

const TEXT = "The tide turned early.";
const markers = (page: Page) => prose(page).locator(".footnote-marker");
const dialog = (page: Page) => page.locator("#footnote-dialog");
const footnoteButton = (page: Page) => page.locator("#footnote-button");
const footnoteText = (page: Page) =>
  dialog(page).getByLabel("Footnote text", { exact: true });
const saved = (page: Page) =>
  expect(page.locator("#save-status")).toHaveText("Saved");

async function press(target: Locator, key = "Enter") {
  await target.focus();
  await target.press(key);
}
async function createBook(page: Page) {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill(TEXT);
  await saved(page);
}
/** Put the cursor after `count` characters of the first paragraph. */
async function cursorAt(page: Page, count: number) {
  await prose(page).focus();
  await page.keyboard.press("Home");
  for (let step = 0; step < count; step++)
    await page.keyboard.press("ArrowRight");
}
/** Insert a footnote with the toolbar button and the keyboard only. */
async function insertFootnote(page: Page, body: string) {
  await expect(footnoteButton(page)).toHaveText("Insert footnote");
  await press(footnoteButton(page));
  await expect(
    dialog(page).getByRole("heading", { name: "New footnote" }),
  ).toBeVisible();
  await expect(footnoteText(page)).toBeFocused();
  await page.keyboard.type(body);
  await press(dialog(page).getByRole("button", { name: "Save footnote" }));
  await expect(dialog(page)).not.toBeVisible();
  await expect(prose(page)).toBeFocused();
}
async function expectMarkers(page: Page, bodies: string[]) {
  await expect(markers(page)).toHaveCount(bodies.length);
  for (const [index, body] of bodies.entries()) {
    const marker = markers(page).nth(index);
    await expect(marker).toHaveText(`Footnote ${index + 1}`);
    await expect(marker).toHaveAttribute("title", body);
  }
}

test("keyboard insertion, editing, removal, undo and reopening keep footnotes and counts", async ({
  page,
}) => {
  await createBook(page);
  await expect(page.locator("#word-count")).toHaveText("4 words");

  await cursorAt(page, "The tide".length);
  await insertFootnote(page, "Harbour tables, 1931");
  await expect(prose(page)).toHaveText(`The tideFootnote 1 turned early.`);
  await expectMarkers(page, ["Harbour tables, 1931"]);

  // A footnote before the first renumbers both without swapping their text.
  await cursorAt(page, 0);
  await insertFootnote(page, "First source");
  await expectMarkers(page, ["First source", "Harbour tables, 1931"]);
  await expect(page.locator("#word-count")).toHaveText("4 words");

  // The cursor sits just after marker 1; Left selects it and Enter opens it.
  await page.keyboard.press("ArrowLeft");
  await expect(footnoteButton(page)).toHaveText("Edit footnote 1");
  await page.keyboard.press("Enter");
  await expect(
    dialog(page).getByRole("heading", { name: "Footnote 1" }),
  ).toBeVisible();
  await expect(footnoteText(page)).toHaveValue("First source");
  await footnoteText(page).press("End");
  await page.keyboard.type(", revised");
  // Escape never discards typed text.
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole("alert")).toContainText(
    "Save the footnote, or choose Cancel",
  );
  await press(dialog(page).getByRole("button", { name: "Save footnote" }));
  await expect(prose(page)).toBeFocused();
  await expectMarkers(page, ["First source, revised", "Harbour tables, 1931"]);

  // Pointer activation opens the second footnote; Escape returns focus.
  await markers(page).nth(1).click();
  await expect(
    dialog(page).getByRole("heading", { name: "Footnote 2" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).not.toBeVisible();
  await expect(prose(page)).toBeFocused();

  // Removing is undoable and the footnote returns with its text and number.
  await markers(page).nth(0).click();
  await press(dialog(page).getByRole("button", { name: "Remove footnote" }));
  await expect(prose(page)).toBeFocused();
  await expect(
    page.getByText("Footnote removed. Undo restores it."),
  ).toBeAttached();
  await expectMarkers(page, ["Harbour tables, 1931"]);
  await page.keyboard.press("Control+z");
  await expectMarkers(page, ["First source, revised", "Harbour tables, 1931"]);

  // Deleting the whole passage and undoing keeps both footnotes intact.
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await expect(markers(page)).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expectMarkers(page, ["First source, revised", "Harbour tables, 1931"]);
  await page.keyboard.press("Control+y");
  await expect(markers(page)).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expectMarkers(page, ["First source, revised", "Harbour tables, 1931"]);
  await saved(page);

  await page.reload();
  await expectMarkers(page, ["First source, revised", "Harbour tables, 1931"]);
  await expect(prose(page)).toHaveText(
    "Footnote 1The tideFootnote 2 turned early.",
  );
  await expect(page.locator("#word-count")).toHaveText("4 words");
});

test("blank footnotes are refused and a failed save keeps the footnote for retry", async ({
  page,
}) => {
  await createBook(page);
  await cursorAt(page, TEXT.length);
  await press(footnoteButton(page));
  await press(dialog(page).getByRole("button", { name: "Save footnote" }));
  await expect(dialog(page).getByRole("alert")).toHaveText(
    "Enter the footnote text.",
  );
  await press(dialog(page).getByRole("button", { name: "Cancel" }));
  await expect(markers(page)).toHaveCount(0);

  await breakBookSaves(page);
  await insertFootnote(page, "Unsaved source");
  await expect(page.locator("#save-status")).toHaveText("Save failed");
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing recovery copy");
  const recovery = JSON.parse(await readFile(path, "utf8"));
  expect(JSON.stringify(recovery.book)).toContain("Unsaved source");
  await retrySaveAfterRepair(page);
  await saved(page);
  await page.reload();
  await expectMarkers(page, ["Unsaved source"]);
});

test("read-only tabs can read a footnote without changing it", async ({
  page,
  context,
}) => {
  await createBook(page);
  await cursorAt(page, TEXT.length);
  await insertFootnote(page, "Owner's source");
  await saved(page);
  const second = await context.newPage();
  await openBook(second);
  await expectMarkers(second, ["Owner's source"]);
  await expect(footnoteButton(second)).toBeDisabled();
  await markers(second).first().click();
  await expect(dialog(second)).toContainText(
    "Read-only. Take editing control to change footnotes.",
  );
  await expect(footnoteText(second)).toHaveJSProperty("readOnly", true);
  await expect(
    dialog(second).getByRole("button", { name: "Save footnote" }),
  ).toBeHidden();
  await press(dialog(second).getByRole("button", { name: "Close" }));
  await expect(dialog(second)).not.toBeVisible();
});

test("clicking the right half of a marker that ends a paragraph opens it", async ({
  page,
}) => {
  await createBook(page);
  await cursorAt(page, TEXT.length);
  await insertFootnote(page, "Closing source");
  await saved(page);
  const marker = markers(page).first();
  const box = await marker.boundingBox();
  if (!box) throw new Error("The marker has no box to click.");
  // The right half resolves to the position after the marker, the end of the
  // paragraph, where no node follows (regression: the click threw there).
  await marker.click({ position: { x: box.width - 1, y: box.height / 2 } });
  await expect(
    dialog(page).getByRole("heading", { name: "Footnote 1" }),
  ).toBeVisible();
  await expect(footnoteText(page)).toHaveValue("Closing source");
});
