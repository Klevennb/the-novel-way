import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";
import { breakBookSaves, retrySaveAfterRepair } from "./storage-failure";

const status = (page: Page) => page.locator("#save-status");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const toolbar = (page: Page) =>
  page.getByRole("group", { name: "Formatting controls", exact: true });
const goalLine = (page: Page) => page.locator("#goal-line");
const showGoalLine = (page: Page) =>
  page.getByRole("checkbox", { name: /Show today.s words above/ });

async function createBook(page: Page, text = "The tide turned early.") {
  await openBook(page);
  await button(page, "Create book").click();
  await prose(page).fill(text);
  await expect(status(page)).toHaveText("Saved");
}

/** Everything focus mode hides, beside what it keeps. */
async function expectFocused(page: Page, focused: boolean) {
  const hidden = [
    page.getByRole("link", { name: "Read book", exact: true }),
    toolbar(page),
    page.getByRole("combobox", { name: "Current chapter" }),
    page.locator("#notes-region"),
    page.locator("#chapter-organization"),
    page.locator("#book-details"),
    button(page, "Download recovery copy"),
  ];
  for (const part of hidden)
    await (focused ? expect(part).toBeHidden() : expect(part).toBeVisible());
  await expect(page.locator("#chapter-heading")).toBeVisible();
  await expect(prose(page)).toBeVisible();
  await expect(status(page)).toBeVisible();
  await expect(page.locator("#word-count")).toBeVisible();
}

test("focus mode hides all but the chapter, is remembered, and leaves by button or shortcut", async ({
  page,
  context,
}) => {
  await createBook(page);
  await expectFocused(page, false);
  const width = (await prose(page).boundingBox())?.width;

  await button(page, "Focus mode").click();
  await expectFocused(page, true);
  const leave = button(page, "Leave focus mode");
  await expect(leave).toBeVisible();
  await expect(leave).toHaveAttribute("aria-keyshortcuts", "Control+Shift+F");
  // The text keeps its line length.
  expect((await prose(page).boundingBox())?.width).toBeCloseTo(width ?? 0, 0);
  await prose(page).press("End");
  await page.keyboard.type(" Gulls followed.");
  await expect(status(page)).toHaveText("Saved");
  await expect(page.locator("#word-count")).toHaveText("6 words");

  // Remembered on this device; a read-only tab still says so and offers control.
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(button(second, "Leave focus mode")).toBeVisible();
  await expect(second.locator("#access-notice")).toHaveAttribute(
    "data-access",
    "read-only",
  );
  await expect(button(second, "Take editing control")).toBeVisible();
  await second.close();

  await page.reload();
  await expectFocused(page, true);
  await prose(page).press("Control+Shift+KeyF");
  await expectFocused(page, false);
  await expect(prose(page)).toBeFocused();
  await prose(page).press("Control+Shift+KeyF");
  await expectFocused(page, true);
  await button(page, "Leave focus mode").click();
  await page.reload();
  await expectFocused(page, false);
});

test("a failed save in focus mode shows the whole save bar until it recovers", async ({
  page,
}) => {
  await createBook(page);
  await button(page, "Focus mode").click();
  await expectFocused(page, true);
  await breakBookSaves(page);
  await prose(page).press("End");
  await page.keyboard.type(" Rain.");
  await expect(status(page)).toHaveText("Save failed");
  await expect(page.locator("#save-error")).toBeVisible();
  await expect(button(page, "Retry save")).toBeVisible();
  await expect(button(page, "Download recovery copy")).toBeVisible();
  await expect(toolbar(page)).toBeHidden();

  await retrySaveAfterRepair(page);
  await expect(status(page)).toHaveText("Saved");
  await expect(button(page, "Download recovery copy")).toBeHidden();
  await expect(button(page, "Leave focus mode")).toBeVisible();
});

test("the goal line shows today's words and what is left, on this device", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await createBook(page, "One two three");
  await expect(goalLine(page)).toBeHidden();
  await expect(showGoalLine(page)).not.toBeChecked();
  await showGoalLine(page).check();
  await expect(goalLine(page)).toHaveText("3 words today");

  await page.getByLabel("Goal target words", { exact: true }).fill("100");
  await page.getByLabel("Goal start date", { exact: true }).fill("2026-12-10");
  await page.getByLabel("Goal end date", { exact: true }).fill("2026-12-10");
  await button(page, "Save writing goal").click();
  await expect(status(page)).toHaveText("Saved");
  // Today's words stay as counted; what is left counts from the words the
  // goal was saved with, like the daily target.
  await expect(goalLine(page)).toHaveText("3 words today · 97 left today");
  await prose(page).press("End");
  await page.keyboard.type(" four five");
  await expect(goalLine(page)).toHaveText("5 words today · 95 left today");
  await expect(status(page)).toHaveText("Saved");
  await expect(goalLine(page)).not.toHaveAttribute("aria-live", /.*/);

  await button(page, "Focus mode").click();
  await expect(goalLine(page)).toBeVisible();
  await page.reload();
  await expect(goalLine(page)).toHaveText("5 words today · 95 left today");
  await button(page, "Leave focus mode").click();
  await showGoalLine(page).uncheck();
  await expect(goalLine(page)).toBeHidden();
  await page.reload();
  await expect(goalLine(page)).toBeHidden();
  await expect(showGoalLine(page)).not.toBeChecked();
});

test("showing a passage's note leaves focus mode for the note beside it", async ({
  page,
}) => {
  await createBook(page, "The lantern swung over the harbour.");
  await prose(page).focus();
  await page.evaluate(() => {
    const text = document.querySelector(".ProseMirror p")?.firstChild;
    if (!(text instanceof Text)) throw new Error("Missing the passage");
    getSelection()?.setBaseAndExtent(text, 4, text, 11);
  });
  await button(page, "Add note to selected passage").click();
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Brass, not tin.");
  await expect(status(page)).toHaveText("Saved");

  await button(page, "Focus mode").click();
  await expectFocused(page, true);
  await page.locator(".passage-note-mark").click();
  await expectFocused(page, false);
  await expect(
    page.getByRole("textbox", { name: "Note text", exact: true }),
  ).toHaveValue("Brass, not tin.");
  await expect(button(page, "Focus mode")).toBeVisible();
});
