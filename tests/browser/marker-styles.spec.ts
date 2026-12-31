import type { Locator, Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";

const TEXT = "The tide turned early.";
const markers = (page: Page) => prose(page).locator(".footnote-marker");
/** What a sighted author sees on each marker. */
const shown = (page: Page) => markers(page).locator('[aria-hidden="true"]');
const dialog = (page: Page) => page.locator("#footnote-dialog");
const footnoteButton = (page: Page) => page.locator("#footnote-button");
const styles = (page: Page) =>
  page.getByRole("group", { name: "Footnote and citation markers" });
const numbersChoice = (page: Page) =>
  styles(page).getByRole("radio", { name: "Numbers (1, 2, 3)" });
const symbolsChoice = (page: Page) =>
  styles(page).getByRole("radio", { name: "Symbols (*, †, ‡, §)" });
const saved = (page: Page) =>
  expect(page.locator("#save-status")).toHaveText("Saved");

async function press(target: Locator, key = "Enter") {
  await target.focus();
  await target.press(key);
}
async function cursorAt(page: Page, count: number) {
  await prose(page).focus();
  await page.keyboard.press("Home");
  for (let step = 0; step < count; step++)
    await page.keyboard.press("ArrowRight");
}
async function insertFootnote(page: Page, body: string) {
  await press(footnoteButton(page));
  await expect(
    dialog(page).getByLabel("Footnote text", { exact: true }),
  ).toBeFocused();
  await page.keyboard.type(body);
  await press(dialog(page).getByRole("button", { name: "Save footnote" }));
  await expect(dialog(page)).not.toBeVisible();
}
async function takeControlIfNeeded(page: Page) {
  const takeover = page.getByRole("button", {
    name: "Take editing control",
    exact: true,
  });
  await expect(page.locator("#ownership")).toHaveText(/This tab|Read-only/);
  if (await takeover.isVisible()) {
    await takeover.click();
    await page
      .getByRole("button", { name: "Write in this tab", exact: true })
      .click();
    await expect(page.locator("#ownership")).toHaveText(
      "This tab controls editing.",
    );
  }
}

test("switching to symbols by keyboard relabels markers in order and keeps their footnotes", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill(TEXT);
  await saved(page);
  await cursorAt(page, "The tide".length);
  await insertFootnote(page, "Harbour tables");
  await prose(page).focus();
  await page.keyboard.press("End");
  await insertFootnote(page, "Pilot's log");
  await saved(page);
  await expect(markers(page)).toHaveText(["Footnote 1", "Footnote 2"]);
  await expect(numbersChoice(page)).toBeChecked();

  // Arrow keys move between radio buttons and apply the choice at once.
  await press(numbersChoice(page), "ArrowDown");
  await expect(symbolsChoice(page)).toBeChecked();
  await expect(page.locator("#book-details")).toContainText(
    "Markers now use symbols.",
  );
  await expect(shown(page)).toHaveText(["*", "†"]);
  // Screen readers hear the kind and number, never the symbol's name.
  await expect(markers(page).locator(".visually-hidden")).toHaveText([
    "Footnote 1",
    "Footnote 2",
  ]);
  await expect(markers(page).nth(0)).toHaveAttribute("title", "Harbour tables");
  await expect(markers(page).nth(1)).toHaveAttribute("title", "Pilot's log");
  await expect(page.locator("#word-count")).toHaveText("4 words");
  await saved(page);

  // A new first footnote shifts every label; undo shifts them back.
  await cursorAt(page, 0);
  await insertFootnote(page, "Opening");
  await expect(shown(page)).toHaveText(["*", "†", "‡"]);
  await expect(markers(page).nth(1)).toHaveAttribute("title", "Harbour tables");
  await press(page.getByRole("button", { name: "Undo", exact: true }));
  await expect(shown(page)).toHaveText(["*", "†"]);
  await expect(markers(page).nth(0)).toHaveAttribute("title", "Harbour tables");

  // The dialog keeps the numbered name and shows the symbol beside it.
  // Moving onto a marker with the arrow keys selects it.
  await cursorAt(page, "The tide".length);
  await page.keyboard.press("ArrowRight");
  await expect(footnoteButton(page)).toHaveText("Edit footnote 1");
  await page.keyboard.press("Enter");
  await expect(
    dialog(page).getByRole("heading", { name: "Footnote 1", exact: true }),
  ).toBeVisible();
  await expect(dialog(page).getByRole("heading")).toHaveText("Footnote 1 (*)");
  await press(dialog(page).getByRole("button", { name: "Cancel" }));
  await saved(page);

  // The choice is remembered, and each chapter restarts its sequence.
  await page.reload();
  await expect(shown(page)).toHaveText(["*", "†"]);
  await expect(symbolsChoice(page)).toBeChecked();
  await takeControlIfNeeded(page);
  await page.getByText("Organize chapters", { exact: true }).click();
  await page.getByLabel("New chapter title", { exact: true }).fill("Second");
  await press(
    page.getByRole("button", { name: "Create chapter", exact: true }),
  );
  await page.getByLabel("Current chapter").selectOption({ label: "Second" });
  await prose(page).fill("Gulls rose.");
  await cursorAt(page, "Gulls rose.".length);
  await insertFootnote(page, "Gull count");
  await expect(shown(page)).toHaveText(["*"]);

  // Switching back restores numbers without changing a footnote.
  await press(symbolsChoice(page), "ArrowUp");
  await expect(numbersChoice(page)).toBeChecked();
  await expect(markers(page)).toHaveText(["Footnote 1"]);
  await expect(markers(page).first()).toHaveAttribute("title", "Gull count");
  await saved(page);
  await page.getByLabel("Current chapter").selectOption({ label: "Chapter 1" });
  await expect(markers(page)).toHaveText(["Footnote 1", "Footnote 2"]);
});

test("a fifth symbol marker doubles rather than repeating the first", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill("One two three four five");
  await saved(page);
  await press(numbersChoice(page), "ArrowDown");
  for (const word of ["five", "four", "three", "two", "One"]) {
    await cursorAt(page, "One two three four five".indexOf(word) + word.length);
    await insertFootnote(page, `About ${word}`);
  }
  await expect(shown(page)).toHaveText(["*", "†", "‡", "§", "**"]);
  await expect(markers(page).nth(4)).toHaveAttribute("title", "About five");
  await expect(page.locator("#word-count")).toHaveText("5 words");
});

test("read-only tabs show the book's style but cannot change it", async ({
  page,
  context,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill(TEXT);
  await cursorAt(page, TEXT.length);
  await insertFootnote(page, "Harbour tables");
  await press(numbersChoice(page), "ArrowDown");
  await saved(page);
  const second = await context.newPage();
  await openBook(second);
  await expect(shown(second)).toHaveText(["*"]);
  await expect(symbolsChoice(second)).toBeChecked();
  await expect(symbolsChoice(second)).toBeDisabled();
  await expect(numbersChoice(second)).toBeDisabled();
});
