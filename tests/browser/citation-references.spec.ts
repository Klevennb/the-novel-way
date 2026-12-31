import type { Locator, Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";

const TEXT = "The tide turned early.";
const markers = (page: Page) => prose(page).locator(".footnote-marker");
const dialog = (page: Page) => page.locator("#citation-dialog");
const citations = (page: Page) => page.locator("#citations");
const citeButton = (page: Page) => page.locator("#cite-button");
const markerButton = (page: Page) => page.locator("#footnote-button");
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
async function addSource(page: Page, title: string) {
  await citations(page)
    .getByLabel("Authors or creators", { exact: true })
    .fill("Harbour Office");
  const field = citations(page).getByLabel("Title", { exact: true });
  await field.fill(title);
  await press(field);
  await expect(
    citations(page).getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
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
    // The confirmation is modal until control changes hands.
    await expect(page.locator("#ownership")).toHaveText(
      "This tab controls editing.",
    );
  }
}
/** Cite with the keyboard: open the dialog, choose a source, insert it. */
async function cite(page: Page, title: string) {
  await press(citeButton(page));
  await expect(
    dialog(page).getByRole("heading", { name: "Cite a source" }),
  ).toBeVisible();
  const choice = dialog(page).getByLabel("Source", { exact: true });
  await expect(choice).toBeFocused();
  await choice.selectOption({ label: `${title} — Harbour Office` });
  await press(dialog(page).getByRole("button", { name: "Insert citation" }));
  await expect(dialog(page)).not.toBeVisible();
  await expect(prose(page)).toBeFocused();
}
/** Select the marker just before the cursor and open it with Enter. */
async function openPrevious(page: Page, heading: string) {
  await page.keyboard.press("ArrowLeft");
  await expect(markerButton(page)).toHaveText(`Open ${heading.toLowerCase()}`);
  await page.keyboard.press("Enter");
  await expect(
    dialog(page).getByRole("heading", { name: heading }),
  ).toBeVisible();
}

test("keyboard citing, repeated sources, edits, guarded deletion, undo and reopening", async ({
  page,
}) => {
  await createBook(page);

  // An empty collection offers a route to add a source and come back.
  await cursorAt(page, "The tide".length);
  await press(citeButton(page));
  await expect(dialog(page)).toContainText("No citations yet.");
  const add = dialog(page).getByRole("button", { name: "Add a citation" });
  await expect(add).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Citations and references" }),
  ).toBeFocused();
  await addSource(page, "Harbour tables");
  await press(citations(page).getByRole("button", { name: "Back to writing" }));
  // The dialog resumes where the author left off, and the cursor is kept.
  const choice = dialog(page).getByLabel("Source", { exact: true });
  await expect(choice).toBeFocused();
  await press(dialog(page).getByRole("button", { name: "Insert citation" }));
  await expect(prose(page)).toBeFocused();
  await expect(prose(page)).toHaveText("The tideCitation 1 turned early.");

  // The same source again, at the end, gets its own number.
  await page.keyboard.press("End");
  await cite(page, "Harbour tables");
  await expect(markers(page)).toHaveText(["Citation 1", "Citation 2"]);
  await expect(page.locator("#word-count")).toHaveText("4 words");

  // Opening shows the current details; Escape returns to the reference.
  await openPrevious(page, "Citation 2");
  await expect(dialog(page)).toContainText("Harbour tables");
  await page.keyboard.press("Escape");
  await expect(prose(page)).toBeFocused();
  await expect(markerButton(page)).toHaveText("Insert footnote");

  // Editing the citation changes every reference; deletion is refused.
  await press(page.getByRole("button", { name: "Citations and references" }));
  await press(
    citations(page).getByRole("button", { name: "Edit “Harbour tables”" }),
  );
  const title = citations(page).getByLabel("Title", { exact: true });
  await title.fill("Harbour tables, revised");
  await press(title);
  await addSource(page, "Coastal atlas");
  await press(
    citations(page).getByRole("button", {
      name: "Delete “Harbour tables, revised”",
    }),
  );
  await expect(citations(page).locator("[data-command-error]")).toContainText(
    "is still cited in “Chapter 1”",
  );
  await expect(
    citations(page).getByRole("heading", { name: "Harbour tables, revised" }),
  ).toBeVisible();
  await press(citations(page).getByRole("button", { name: "Back to writing" }));

  // Retarget the second reference only; undo restores its link.
  await prose(page).focus();
  await page.keyboard.press("End");
  await openPrevious(page, "Citation 2");
  await expect(dialog(page)).toContainText("Harbour tables, revised");
  const other = dialog(page).getByLabel("Cite a different source", {
    exact: true,
  });
  await other.selectOption({ label: "Coastal atlas — Harbour Office" });
  await press(dialog(page).getByRole("button", { name: "Use this source" }));
  await expect(prose(page)).toBeFocused();
  await openPrevious(page, "Citation 2");
  await expect(dialog(page)).toContainText("Coastal atlas");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await page.keyboard.press("End");
  await openPrevious(page, "Citation 2");
  await expect(dialog(page)).toContainText("Harbour tables, revised");

  // Removing one reference leaves the other; undo brings it back.
  await press(
    dialog(page).getByRole("button", { name: "Remove citation reference" }),
  );
  await expect(prose(page)).toBeFocused();
  await expect(markers(page)).toHaveText(["Citation 1"]);
  await page.keyboard.press("Control+z");
  await expect(markers(page)).toHaveText(["Citation 1", "Citation 2"]);
  await saved(page);

  await page.reload();
  await expect(markers(page)).toHaveText(["Citation 1", "Citation 2"]);
  await expect(page.locator("#word-count")).toHaveText("4 words");
  await markers(page).first().click();
  await expect(dialog(page)).toContainText("Harbour tables, revised");
  await page.keyboard.press("Escape");
  await takeControlIfNeeded(page);

  // A second chapter cites the same source with its own numbering.
  await page.getByText("Organize chapters", { exact: true }).click();
  await page.getByLabel("New chapter title", { exact: true }).fill("Second");
  await press(
    page.getByRole("button", { name: "Create chapter", exact: true }),
  );
  await page.getByLabel("Current chapter").selectOption({ label: "Second" });
  await prose(page).fill("Gulls rose.");
  await cite(page, "Harbour tables, revised");
  await expect(markers(page)).toHaveText(["Citation 1"]);
  await saved(page);
  await press(page.getByRole("button", { name: "Citations and references" }));
  await press(
    citations(page).getByRole("button", {
      name: "Delete “Harbour tables, revised”",
    }),
  );
  await expect(citations(page).locator("[data-command-error]")).toContainText(
    "is still cited in “Chapter 1” and “Second”",
  );
});

test("read-only tabs can read a citation reference without changing it", async ({
  page,
  context,
}) => {
  await createBook(page);
  await press(page.getByRole("button", { name: "Citations and references" }));
  await addSource(page, "Harbour tables");
  await press(citations(page).getByRole("button", { name: "Back to writing" }));
  await cursorAt(page, TEXT.length);
  await cite(page, "Harbour tables");
  await saved(page);
  const second = await context.newPage();
  await openBook(second);
  await expect(markers(second)).toHaveText(["Citation 1"]);
  await expect(citeButton(second)).toBeDisabled();
  await markers(second).first().click();
  await expect(dialog(second)).toContainText(
    "Read-only. Take editing control to change citation references.",
  );
  await expect(dialog(second)).toContainText("Harbour tables");
  await expect(
    dialog(second).getByRole("button", { name: "Remove citation reference" }),
  ).toBeHidden();
  await press(dialog(second).getByRole("button", { name: "Close" }));
  await expect(dialog(second)).not.toBeVisible();
});
