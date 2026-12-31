import { REMOVE_CHAPTER } from "./chapter-helpers";
import { openBook } from "./book-navigation";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import {
  activate,
  addPicture,
  pngFile,
  prose,
  type ChosenFile,
} from "./transfer-helpers";

/** Author-only text that must never reach the reader, PDF or its metadata. */
export const PRIVATE = {
  chapterNote: "Private release plan for the harbour",
  passageNote: "Private passage reasoning about roofs",
  pictureNote: "Private picture research notes",
  cardText: "Private card text about Ada",
  mapTopic: "Private map topic arrival",
  placeholder: "Private placeholder map description",
} as const;

export const TEMPLATES = [
  { label: "Blank beginning", chapters: 1 },
  { label: "Light chapter outline", chapters: 6 },
  { label: "Guided three-act outline", chapters: 9 },
] as const;

const saved = (page: Page) =>
  expect(page.getByRole("status")).toHaveText("Saved");
const board = (page: Page) => page.locator("#idea-board");
const maps = (page: Page) => page.locator("#mind-maps");

/** Take editing control when another (closed) page still holds it. */
export async function takeControlIfNeeded(page: Page) {
  const takeover = page.getByRole("button", {
    name: "Take editing control",
    exact: true,
  });
  await expect(page.locator("#ownership")).toHaveText(/This tab|Read-only/);
  if (await takeover.isVisible()) {
    await takeover.click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Write in this tab", exact: true })
      .click();
  }
}

export async function startFromTemplate(page: Page, template: string) {
  await openBook(page);
  await page.getByLabel("Book title", { exact: true }).fill("Release book");
  await page.getByLabel("Author name (optional)").fill("Release Author");
  await page.getByLabel(template, { exact: true }).check();
  await page.getByLabel("Set a writing goal").check();
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Release book", exact: true }),
  ).toBeVisible();
}

/** Formatted prose with a heading, bold, a quotation and a scene break. */
export async function writeFormattedProse(page: Page) {
  const editor = prose(page);
  await editor.focus();
  await page.keyboard.type("Harbour");
  await page.getByRole("button", { name: "Heading 1", exact: true }).click();
  await editor.press("End");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Paragraph", exact: true }).click();
  await page.keyboard.type("Rain fell on the roofs.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Hold fast.");
  await page.getByRole("button", { name: "Quotation", exact: true }).click();
  await page.getByRole("button", { name: "Scene break", exact: true }).click();
  await expect(editor.locator("h1")).toHaveText("Harbour");
  await expect(editor.locator("blockquote")).toHaveText("Hold fast.");
  await expect(editor.locator("hr")).toHaveCount(1);
  // Bold "Rain", the first word of the paragraph.
  await selectInParagraph(page, 0, 4);
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await expect(editor.locator("strong")).toHaveText("Rain");
  await saved(page);
}

/** Select characters of the first paragraph using only the keyboard. */
async function selectInParagraph(page: Page, start: number, length: number) {
  await prose(page).locator("p").first().click();
  await page.keyboard.press("Home");
  for (let index = 0; index < start; index++)
    await page.keyboard.press("ArrowRight");
  for (let index = 0; index < length; index++)
    await page.keyboard.press("Shift+ArrowRight");
}

export async function addNotes(page: Page) {
  await activate(page, "Add chapter note");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill(PRIVATE.chapterNote);
  await saved(page);
  // "roofs" in "Rain fell on the roofs."
  await selectInParagraph(page, 17, 5);
  await activate(page, "Add note to selected passage");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill(PRIVATE.passageNote);
  await expect(
    page.getByRole("region", { name: "Note attachment" }).locator("blockquote"),
  ).toHaveText("roofs");
  await saved(page);
}

export async function addPictureWithNote(page: Page) {
  await prose(page).locator("blockquote").click();
  await addPicture(page, pngFile(), "A lighthouse on a cliff", "The old light");
  await activate(page, "Add note to selected picture");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill(PRIVATE.pictureNote);
  await saved(page);
}

export async function setWritingPreferences(page: Page) {
  await page.getByText("Writing preferences", { exact: true }).click();
  await page.getByLabel("Writing size (px)").fill("21");
  await saved(page);
}

/** Create, describe, move, remove and restore chapters; keep one in trash. */
export async function organizeChapters(page: Page) {
  await page.getByText("Organize chapters", { exact: true }).click();
  for (const title of ["Coda", "Discarded draft"]) {
    await page.getByLabel("New chapter title", { exact: true }).fill(title);
    await activate(page, "Create chapter");
    await saved(page);
  }
  const current = page.getByLabel("Current chapter");
  await current.selectOption({ label: "Discarded draft" });
  await prose(page).fill("Words that will be removed.");
  await saved(page);
  await activate(page, REMOVE_CHAPTER);
  await saved(page);
  await current.selectOption({ label: "Coda" });
  await prose(page).fill("The last light went out.");
  await saved(page);
  await page
    .getByLabel("Chapter status", { exact: true })
    .selectOption("Revising");
  await page.getByLabel("Chapter word target (optional)").fill("3000");
  await activate(page, "Save chapter details");
  await saved(page);
  await activate(page, REMOVE_CHAPTER);
  await saved(page);
  await activate(page, "Restore Coda");
  await saved(page);
  await current.selectOption({ label: "Coda" });
  await expect(prose(page)).toHaveText("The last light went out.");
  await expect(page.getByLabel("Chapter word target (optional)")).toHaveValue(
    "3000",
  );
  await activate(page, "Move chapter up");
  await saved(page);
}

export async function reviseGoal(page: Page) {
  await page.getByLabel("Goal target words", { exact: true }).fill("60000");
  await activate(page, "Save writing goal");
  await expect(page.locator("[data-goal-summary]")).toContainText(
    "suggested target",
  );
  await saved(page);
}

/** A card, a map whose central topic is copied to the board, and a link. */
export async function brainstorm(page: Page) {
  await board(page).getByText("Idea board", { exact: true }).click();
  await board(page)
    .getByLabel("New card type")
    .selectOption({ label: "Character" });
  await board(page).getByLabel("New card title").fill("Ada");
  await board(page).getByLabel("New card text").fill(PRIVATE.cardText);
  await board(page).getByLabel("New card title").press("Enter");
  await expect(
    board(page).getByText("Board saved", { exact: true }),
  ).toBeVisible();
  await maps(page).getByText("Mind maps", { exact: true }).click();
  await maps(page).getByLabel("New map name").fill("Plot");
  await maps(page).getByLabel("Central topic").fill(PRIVATE.mapTopic);
  await maps(page).getByLabel("New map name").press("Enter");
  await expect(
    maps(page).getByText("Mind maps saved", { exact: true }),
  ).toBeVisible();
  // The new map's central topic is selected: copy it to the board.
  await activate(page, "Copy to idea board");
  await expect(
    board(page).locator(".idea-card", { hasText: PRIVATE.mapTopic }),
  ).toHaveCount(1);
  await maps(page).getByLabel("New branch title").fill("Storm");
  await maps(page).getByLabel("New branch title").press("Enter");
  await expect(
    maps(page).getByText("Mind maps saved", { exact: true }),
  ).toBeVisible();
  await board(page).getByLabel("From card").selectOption({ label: "Ada" });
  await board(page)
    .getByLabel("To card")
    .selectOption({ label: PRIVATE.mapTopic });
  await board(page).getByLabel("Connection label (optional)").fill("dreams of");
  await board(page).getByLabel("Connection label (optional)").press("Enter");
  await expect(
    board(page).getByLabel("Connection", { exact: true }),
  ).toContainText(`Ada → ${PRIVATE.mapTopic}: dreams of`);
  await expect(
    board(page).getByText("Board saved", { exact: true }),
  ).toBeVisible();
}

async function downloaded(page: Page, click: () => Promise<void>) {
  const downloading = page.waitForEvent("download");
  await click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Download is missing");
  return readFile(path);
}

export async function downloadFullBackup(page: Page): Promise<ChosenFile> {
  const buffer = await downloaded(page, () =>
    page.getByRole("button", { name: "Download full backup" }).click(),
  );
  return { name: "book.novelway", mimeType: "application/zip", buffer };
}

export async function downloadReaderPdf(page: Page) {
  const button = page.getByRole("button", {
    name: "Download PDF",
    exact: true,
  });
  await expect(button).toBeEnabled({ timeout: 90_000 });
  return downloaded(page, () => button.click());
}
