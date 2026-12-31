import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { downloadCurrentPdf, inspectPdf } from "./print-fixtures";

const prose = (page: Page) =>
  page.getByRole("textbox", { name: "Chapter text", exact: true });
const marks = (page: Page) => page.locator(".passage-note-mark");
const noteTitle = (page: Page) =>
  page.getByRole("textbox", { name: "Note title (optional)" });
const noteBody = (page: Page) =>
  page.getByRole("textbox", { name: "Note text", exact: true });

/** The passage is the 45th of 60 paragraphs, far below the top of the page. */
const passage = "The lantern swung over the harbour.";
const chapter = Array.from({ length: 60 }, (_, index) =>
  index + 1 === 45 ? passage : `Paragraph ${index + 1} of the long chapter.`,
).join("\n");

async function writeLongChapter(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill(chapter);
  await expect(page.getByRole("status")).toHaveText("Saved");
}

/** Scroll the passage to the middle of the window and select one word. */
async function selectWord(page: Page, word: string) {
  await prose(page).focus();
  await page.evaluate((word) => {
    // Marks split the passage into several text nodes.
    const walker = document.createTreeWalker(
      document.querySelector(".ProseMirror") ?? document.body,
      NodeFilter.SHOW_TEXT,
    );
    let text = walker.nextNode();
    while (text && !text.textContent?.includes(word)) text = walker.nextNode();
    if (!(text instanceof Text)) throw new Error(`Missing ${word}`);
    text.parentElement?.scrollIntoView({ block: "center" });
    const start = text.data.indexOf(word);
    getSelection()?.setBaseAndExtent(text, start, text, start + word.length);
  }, word);
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toBe(word);
}

async function addNote(page: Page, word: string, text: string) {
  await selectWord(page, word);
  await page
    .getByRole("button", { name: "Add note to selected passage" })
    .click();
  await noteBody(page).fill(text);
  await expect(page.getByRole("status")).toHaveText("Saved");
}

/** The save bar's bottom edge: content above it is hidden beneath the bar. */
const saveBarBottom = (page: Page) =>
  page
    .locator("#save-bar")
    .evaluate((bar) => bar.getBoundingClientRect().bottom);

test("adding a note far down a chapter keeps the passage in view beside it", async ({
  page,
}) => {
  await writeLongChapter(page);
  await selectWord(page, "lantern");
  const before = await page.evaluate(() => scrollY);
  expect(before).toBeGreaterThan(0);

  await page
    .getByRole("button", { name: "Add note to selected passage" })
    .click();
  await expect(noteTitle(page)).toBeFocused();
  // The page did not scroll away from the passage to reach the note.
  expect(await page.evaluate(() => scrollY)).toBe(before);
  await expect(marks(page)).toHaveText("lantern");
  await expect(marks(page)).toBeInViewport();
  const mark = await marks(page).boundingBox();
  const field = await noteTitle(page).boundingBox();
  const text = await prose(page).boundingBox();
  if (!mark || !field || !text) throw new Error("Missing layout");
  expect(mark.y).toBeGreaterThanOrEqual(await saveBarBottom(page));
  // The note is beside the text, in view at the same time as its passage.
  await expect(noteTitle(page)).toBeInViewport();
  expect(field.x).toBeGreaterThanOrEqual(text.x + text.width);

  // The note editor stays in view as the chapter scrolls on.
  await page.evaluate(() => scrollBy(0, 600));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before);
  await expect(noteTitle(page)).toBeInViewport();
});

test("passages with notes are marked, and a mark opens its note by pointer or keyboard", async ({
  page,
}) => {
  await writeLongChapter(page);
  await expect(marks(page)).toHaveCount(0);
  await addNote(page, "lantern", "Who lit it?");
  await noteTitle(page).fill("Lantern");
  await addNote(page, "harbour", "Which harbour?");
  await expect(marks(page)).toHaveText(["lantern", "harbour"]);
  await expect(marks(page).first()).toHaveAttribute(
    "title",
    /Private note\. Click to show it, or press (Ctrl\+Alt\+M|⌘⌥M)\./,
  );

  // A click shows the note and leaves the caret in the text.
  await marks(page).first().click();
  await expect(noteBody(page)).toHaveValue("Who lit it?");
  await expect(noteTitle(page)).toHaveValue("Lantern");
  await expect(prose(page)).toBeFocused();

  // With the caret in a marked passage, the shortcut moves focus to its note.
  await selectWord(page, "harbour");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ControlOrMeta+Alt+m");
  await expect(noteBody(page)).toBeFocused();
  await expect(noteBody(page)).toHaveValue("Which harbour?");

  // Outside every marked passage the shortcut does nothing.
  await prose(page).focus();
  await page.keyboard.press("ControlOrMeta+Home");
  await page.keyboard.press("ControlOrMeta+Alt+m");
  await expect(prose(page)).toBeFocused();
  await expect(noteBody(page)).toHaveValue("Which harbour?");

  // A mark follows its passage as the text changes, and goes with it.
  await selectWord(page, "harbour");
  await page.keyboard.press("Backspace");
  await expect(marks(page)).toHaveText(["lantern"]);
  await expect(page.getByLabel("Chapter notes", { exact: true })).toContainText(
    "detached",
  );
});

test("marks stay in the editor: the reader, PDF and saved chapter have none", async ({
  page,
}) => {
  await writeLongChapter(page);
  await addNote(page, "lantern", "Who lit it?");
  await expect(marks(page)).toHaveCount(1);

  await page.reload();
  await expect(marks(page)).toHaveText("lantern");
  const saved = await page.evaluate(async () => {
    const path = "/src/platform/browser/backup-repository.ts";
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(path);
    const entryId = new URL(location.href).searchParams.get("entry");
    if (!entryId) throw new Error("The writing page names no entry");
    const repo = new BrowserBackupRepository(undefined, { entryId });
    const snapshot = await repo.snapshot();
    repo.close();
    return JSON.stringify(snapshot);
  });
  expect(saved).toContain("The lantern swung");
  expect(saved).not.toContain("passage-note-mark");

  await page.getByRole("link", { name: "Read book" }).click();
  await expect(page.locator(".reader-text")).toContainText(passage);
  await expect(marks(page)).toHaveCount(0);
  await expect(page.locator(".reader-text [title]")).toHaveCount(0);

  await page.goBack();
  await page.getByRole("link", { name: "Print and PDF" }).click();
  const pdf = await downloadCurrentPdf(page);
  const printed = (await inspectPdf(page, pdf.bytes, [])).pages
    .map((item) => item.text)
    .join("\n");
  expect(printed).toContain("The lantern swung over the harbour.");
  expect(printed).not.toContain("Who lit it?");
  expect(printed).not.toContain("Private note");
});
