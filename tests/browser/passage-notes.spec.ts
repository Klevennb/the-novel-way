import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const prose = (page: Page) =>
  page.getByRole("textbox", { name: "Chapter text", exact: true });
const attachment = (page: Page) =>
  page.getByRole("region", { name: "Note attachment" });
const selectedText = (page: Page) =>
  page.evaluate(() => getSelection()?.toString() ?? "");

/** Select `length` characters after `start` characters using the keyboard. */
async function selectWithKeyboard(page: Page, start: number, length: number) {
  await prose(page).focus();
  await page.keyboard.press("Home");
  for (let index = 0; index < start; index++)
    await page.keyboard.press("ArrowRight");
  for (let index = 0; index < length; index++)
    await page.keyboard.press("Shift+ArrowRight");
}
async function activate(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).focus();
  await page.keyboard.press("Enter");
}
async function writeFirstChapter(page: Page, text: string) {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await prose(page).fill(text);
  await expect(page.getByRole("status")).toHaveText("Saved");
}

test("keyboard passage notes follow edits, detach, reattach and survive reopening", async ({
  page,
}) => {
  await writeFirstChapter(page, "Hello brave world");
  await activate(page, "Add note to selected passage");
  await expect(
    page.getByText("Select chapter text in the editor first", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("No chapter notes yet.")).toBeVisible();

  await selectWithKeyboard(page, 6, 5);
  await expect.poll(() => selectedText(page)).toBe("brave");
  await activate(page, "Add note to selected passage");
  const title = page.getByRole("textbox", { name: "Note title (optional)" });
  const body = page.getByRole("textbox", { name: "Note text", exact: true });
  await expect(title).toBeFocused();
  await title.fill("Why brave?");
  await body.fill("Private reasoning — café 星");
  await expect(attachment(page)).toContainText("Attached to this passage:");
  await expect(attachment(page).locator("blockquote")).toHaveText("brave");
  await expect(
    page.getByText("Note attached to the selected passage."),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(page.getByText("3 words", { exact: true })).toBeVisible();

  await prose(page).focus();
  await page.keyboard.press("Home");
  await page.keyboard.type("Oh, ");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(attachment(page).locator("blockquote")).toHaveText("brave");
  await expect(attachment(page)).toContainText("…Oh, Hello [brave] world…");

  await activate(page, "Go to passage");
  await expect(prose(page)).toBeFocused();
  await expect.poll(() => selectedText(page)).toBe("brave");
  await page.keyboard.press("Backspace");
  await expect(attachment(page)).toContainText("Detached");
  // The earlier confirmation no longer describes this note.
  await expect(
    page.getByText("Note attached to the selected passage."),
  ).toBeHidden();
  await expect(attachment(page).locator("blockquote")).toHaveText("brave");
  await expect(page.getByLabel("Chapter notes", { exact: true })).toContainText(
    "Why brave? — detached",
  );
  await expect(body).toHaveValue("Private reasoning — café 星");
  await expect(
    page.getByRole("button", { name: "Go to passage" }),
  ).toBeHidden();

  await prose(page).press("ControlOrMeta+z");
  await expect(attachment(page)).toContainText("Attached to this passage:");
  await prose(page).press("ControlOrMeta+y");
  await expect(attachment(page)).toContainText("Detached");
  await expect(page.getByRole("status")).toHaveText("Saved");

  await prose(page).focus();
  await page.keyboard.press("End");
  for (let index = 0; index < 5; index++)
    await page.keyboard.press("Shift+ArrowLeft");
  await expect.poll(() => selectedText(page)).toBe("world");
  await activate(page, "Attach to selected passage");
  await expect(
    page.getByText("Note attached to the selected passage."),
  ).toBeVisible();
  await expect(attachment(page).locator("blockquote")).toHaveText("world");
  await expect(page.getByRole("status")).toHaveText("Saved");
  // Undoing the earlier deletion must not reverse the explicit reattachment.
  await prose(page).press("ControlOrMeta+z");
  await expect(prose(page)).toHaveText("Oh, Hello brave world");
  await expect(attachment(page).locator("blockquote")).toHaveText("world");
  await expect(page.getByRole("status")).toHaveText("Saved");

  await page.reload();
  await expect(title).toHaveValue("Why brave?");
  await expect(attachment(page).locator("blockquote")).toHaveText("world");
  await activate(page, "Go to passage");
  await expect.poll(() => selectedText(page)).toBe("world");
});

test("a failed save keeps prose and attachments together until retry", async ({
  page,
}) => {
  await writeFirstChapter(page, "Keep this passage safe");
  await selectWithKeyboard(page, 5, 4);
  await activate(page, "Add note to selected passage");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Note on this");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "books") {
        IDBObjectStore.prototype.put = original;
        throw new DOMException("No storage space", "QuotaExceededError");
      }
      return original.apply(this, args);
    };
  });
  await selectWithKeyboard(page, 0, 0);
  // Apply one edit so the injected failure cannot land between keystrokes.
  await page.keyboard.insertText("Please ");
  await expect(prose(page)).toHaveText("Please Keep this passage safe");
  await expect(page.getByRole("status")).toHaveText("Save failed");
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing recovery download");
  const recovered = JSON.parse(await readFile(path, "utf8")).book;
  expect(recovered.notes[0].anchor).toMatchObject({
    kind: "range",
    from: { offset: 12 },
    to: { offset: 16 },
    excerpt: "this",
  });
  await page.getByRole("button", { name: "Retry save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(prose(page)).toHaveText("Please Keep this passage safe");
  await expect(attachment(page)).toContainText("…Please Keep [this] passage");
});

test("moving focus before selectionchange keeps the final selected character", async ({
  page,
}) => {
  await writeFirstChapter(page, "Hello brave world");
  await prose(page).focus();
  const add = page.getByRole("button", {
    name: "Add note to selected passage",
  });
  await add.evaluate((button) => {
    const text = document.querySelector(".ProseMirror p")?.firstChild;
    if (!(text instanceof Text)) throw new Error("Missing chapter text");
    // Move focus within this task, before the queued selectionchange event.
    window.getSelection()?.setBaseAndExtent(text, 6, text, 11);
    button.focus();
  });
  await page.keyboard.press("Enter");
  await expect(attachment(page).locator("blockquote")).toHaveText("brave");
});

test("removed chapters keep passage notes and restore them attached", async ({
  page,
}) => {
  await writeFirstChapter(page, "The lighthouse keeper waits");
  await selectWithKeyboard(page, 4, 10);
  await expect.poll(() => selectedText(page)).toBe("lighthouse");
  await activate(page, "Add note to selected passage");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Private lighthouse note");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByText("Organize chapters", { exact: true }).click();
  await page.getByLabel("New chapter title").fill("Second");
  await page
    .getByRole("button", { name: "Create chapter", exact: true })
    .click();
  await page.getByLabel("Current chapter").selectOption({ label: "Chapter 1" });
  await page
    .getByRole("button", { name: "Remove chapter", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(page.getByText("Private lighthouse note")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Restore Chapter 1", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByLabel("Current chapter").selectOption({ label: "Chapter 1" });
  await expect(
    page.getByRole("textbox", { name: "Note text", exact: true }),
  ).toHaveValue("Private lighthouse note");
  await expect(attachment(page).locator("blockquote")).toHaveText("lighthouse");
  await activate(page, "Go to passage");
  await expect.poll(() => selectedText(page)).toBe("lighthouse");
});
