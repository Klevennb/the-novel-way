import { REMOVE_CHAPTER } from "./chapter-helpers";
import { openBook } from "./book-navigation";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

const board = (page: Page) => page.locator("#idea-board");
const surface = (page: Page) => board(page).locator(".idea-board-surface");
const card = (page: Page, title: string) =>
  surface(page).locator(".idea-card", { hasText: title });

async function createBook(page: Page, text = "Three chapter words") {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await page.getByLabel("Chapter text", { exact: true }).fill(text);
  await expect(page.getByRole("status")).toHaveText("Saved");
}
async function openBoard(page: Page) {
  const summary = board(page).getByText("Idea board", { exact: true });
  const details = summary.locator("..");
  // Reload and view updates can restore or replace the disclosure.
  await expect
    .poll(async () => {
      if ((await details.getAttribute("open")) === null)
        await summary.press("Enter");
      return details.getAttribute("open");
    })
    .not.toBeNull();
}
/** Add a card using only the keyboard. */
async function addCard(page: Page, kind: string, title: string, text = "") {
  await board(page).getByLabel("New card type").selectOption({ label: kind });
  await board(page).getByLabel("New card title").fill(title);
  await board(page).getByLabel("New card text").fill(text);
  await board(page).getByLabel("New card title").focus();
  await page.keyboard.press("Enter");
  await expect(card(page, title)).toBeFocused();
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
  }
}
const saved = (page: Page) =>
  expect(board(page).getByText("Board saved", { exact: true })).toBeVisible();

test("keyboard-only card lifecycle, connections and chapter links survive reopening", async ({
  page,
}) => {
  await createBook(page);
  await openBoard(page);
  await expect(board(page)).toContainText("No idea cards yet.");
  await addCard(page, "Character", "Ada", "Keeps the light");
  await addCard(page, "Place", "Lighthouse");
  await expect(board(page)).not.toContainText("No idea cards yet.");
  // Connect with labeled selects rather than a drawn gesture.
  await board(page).getByLabel("From card").selectOption({ label: "Ada" });
  await board(page).getByLabel("To card").selectOption({ label: "Lighthouse" });
  await board(page).getByLabel("Connection label (optional)").fill("lives in");
  await board(page).getByLabel("Connection label (optional)").press("Enter");
  await expect(
    board(page).getByLabel("Connection", { exact: true }),
  ).toContainText("Ada → Lighthouse: lives in");
  // Select and edit with the keyboard.
  await card(page, "Ada").focus();
  await page.keyboard.press("Enter");
  await expect(card(page, "Ada")).toHaveAttribute("aria-current", "true");
  await board(page)
    .getByLabel("Card title", { exact: true })
    .fill("Ada Keeper");
  await board(page)
    .getByLabel("Card type", { exact: true })
    .selectOption({ label: "Scene" });
  await board(page).getByLabel("Card title", { exact: true }).press("Enter");
  await expect(card(page, "Ada Keeper")).toContainText("Scene");
  // Keyboard movement: a step and an exact position.
  await board(page)
    .getByRole("button", { name: "Move card right" })
    .press("Enter");
  await expect(board(page).getByLabel("Horizontal position")).toHaveValue("60");
  await board(page).getByLabel("Horizontal position").fill("700");
  await board(page).getByLabel("Vertical position").fill("300");
  await board(page).getByLabel("Vertical position").press("Enter");
  await expect(card(page, "Ada Keeper")).toHaveCSS("left", "700px");
  await board(page)
    .getByRole("button", { name: "Move later in list" })
    .press("Enter");
  await board(page)
    .getByLabel("Chapter to link")
    .selectOption({ label: "Chapter 1" });
  await board(page)
    .getByRole("button", { name: "Link chapter" })
    .press("Enter");
  await expect(
    board(page).getByRole("button", { name: "Unlink Chapter 1" }),
  ).toBeVisible();
  // The list describes the same saved data in words.
  await board(page).getByRole("button", { name: "List view" }).press("Enter");
  const list = board(page).getByRole("list", {
    name: "Idea cards in list order",
  });
  await expect(list.locator("> li").first()).toContainText("Place: Lighthouse");
  await expect(list.locator("> li").nth(1)).toContainText(
    /Scene: Ada Keeper[\s\S]*Keeps the light[\s\S]*Chapters: Chapter 1[\s\S]*Connections: to Lighthouse \(lives in\)/,
  );
  await expect(
    list.getByRole("button", { name: "Scene: Ada Keeper" }),
  ).toBeFocused();
  // Removing a card keeps it and its connection in trash.
  await list.getByRole("button", { name: "Place: Lighthouse" }).press("Enter");
  await board(page).getByRole("button", { name: "Remove card" }).press("Enter");
  const restore = board(page).getByRole("button", {
    name: "Restore place card Lighthouse",
  });
  await expect(restore).toBeFocused();
  await expect(
    board(page).getByRole("button", {
      name: /Restore connection Ada Keeper → Lighthouse: lives in \(returns with its card\)/,
    }),
  ).toBeVisible();
  await saved(page);
  await expect(page.locator("#word-count")).toHaveText("3 words");

  await page.reload();
  await takeControlIfNeeded(page);
  await openBoard(page);
  await expect(card(page, "Ada Keeper")).toHaveCSS("top", "300px");
  await restore.press("Enter");
  await expect(card(page, "Lighthouse")).toBeFocused();
  await expect(
    board(page).getByLabel("Connection", { exact: true }),
  ).toContainText("Ada Keeper → Lighthouse: lives in");
  await expect(board(page)).toContainText("No removed cards.");
  await saved(page);
  // Board text never reaches the reader.
  await openBook(page, "reader");
  await expect(page.locator("main")).toContainText("Three chapter words");
  await expect(page.locator("body")).not.toContainText("Keeps the light");
});

test("dragging moves a card once on release, and Escape cancels a drag", async ({
  page,
}) => {
  await createBook(page);
  await openBoard(page);
  await addCard(page, "Loose idea", "Storm");
  const storm = card(page, "Storm");
  const box = await storm.boundingBox();
  if (!box) throw new Error("Card is not visible");
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 70, { steps: 5 });
  await expect(storm).toHaveClass(/dragging/);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(storm).toHaveCSS("left", "40px");
  await expect(board(page)).toContainText("Move cancelled.");
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 220, box.y + 120, { steps: 8 });
  await page.mouse.up();
  await expect(card(page, "Storm")).toHaveCSS("left", "240px");
  await expect(card(page, "Storm")).toHaveCSS("top", "140px");
  await saved(page);
  await page.reload();
  await takeControlIfNeeded(page);
  await openBoard(page);
  await expect(card(page, "Storm")).toHaveCSS("left", "240px");
  // A plain click still selects.
  await card(page, "Storm").click();
  await expect(board(page).getByLabel("Horizontal position")).toHaveValue(
    "240",
  );
});

test("links to removed chapters stay explicit and return when the chapter is restored", async ({
  page,
}) => {
  await createBook(page);
  await page.getByText("Organize chapters", { exact: true }).click();
  await page.getByLabel("New chapter title", { exact: true }).fill("Second");
  await page
    .getByRole("button", { name: "Create chapter", exact: true })
    .click();
  await openBoard(page);
  await addCard(page, "Character", "Ada");
  await card(page, "Ada").press("Enter");
  await board(page)
    .getByLabel("Chapter to link")
    .selectOption({ label: "Second" });
  await board(page).getByRole("button", { name: "Link chapter" }).click();
  await page.getByLabel("Current chapter").selectOption({ label: "Second" });
  await page
    .getByRole("button", { name: "Move chapter up", exact: true })
    .click();
  await page.getByRole("button", { name: REMOVE_CHAPTER }).click();
  await expect(
    board(page).getByRole("button", {
      name: "Unlink Second (unavailable: in chapter trash)",
    }),
  ).toBeVisible();
  await expect(board(page).getByLabel("Chapter to link")).not.toContainText(
    "Second",
  );
  await page
    .getByRole("button", { name: "Restore Second", exact: true })
    .click();
  await expect(
    board(page).getByRole("button", { name: "Unlink Second", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Saved");
});

test("a failed board save keeps changes and typed text, and retry saves them", async ({
  page,
}) => {
  await createBook(page);
  await openBoard(page);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    (window as unknown as { restorePut: () => void }).restorePut = () => {
      IDBObjectStore.prototype.put = original;
    };
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "books")
        throw new DOMException("No space", "QuotaExceededError");
      return original.apply(this, args);
    };
  });
  await addCard(page, "Place", "Harbour", "Unsaved place");
  await expect(
    board(page).getByText("Board save failed", { exact: true }),
  ).toBeVisible();
  // The save bar announces the failure; this line explains it in place.
  await expect(board(page).locator("[data-save-error]")).toContainText(
    "Your board changes are kept.",
  );
  await board(page).getByLabel("New card title").fill("Typed but not added");
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing recovery copy");
  const recovery = JSON.parse(await readFile(path, "utf8"));
  expect(recovery.book.ideaBoard.cards[0].title).toBe("Harbour");
  expect(recovery.unprocessedIdeaBoard.newCard.title).toBe(
    "Typed but not added",
  );
  await page.evaluate(() =>
    (window as unknown as { restorePut: () => void }).restorePut(),
  );
  await board(page).getByRole("button", { name: "Retry saving board" }).click();
  await saved(page);
  await expect(board(page).getByLabel("New card title")).toHaveValue(
    "Typed but not added",
  );
  await board(page).getByLabel("New card title").fill("");
  await page.reload();
  await takeControlIfNeeded(page);
  await openBoard(page);
  await expect(card(page, "Harbour")).toBeVisible();
});

test("read-only tabs show the board without changing it and keep typed text", async ({
  page,
  context,
}) => {
  await createBook(page);
  await openBoard(page);
  await addCard(page, "Scene", "Opening");
  await saved(page);
  const second = await context.newPage();
  await openBook(second);
  await openBoard(second);
  await expect(board(second)).toContainText(
    "Read-only. Take editing control to change the idea board.",
  );
  await expect(card(second, "Opening")).toBeVisible();
  await expect(
    board(second).getByRole("button", { name: "Add card" }),
  ).toBeDisabled();
  await board(page).getByLabel("New card title").fill("Draft in owner tab");
  await second
    .getByRole("button", { name: "Take editing control", exact: true })
    .click();
  await second
    .getByRole("button", { name: "Write in this tab", exact: true })
    .click();
  await expect(
    board(page).getByRole("button", { name: "Add card" }),
  ).toBeDisabled();
  await expect(board(page).getByLabel("New card title")).toHaveValue(
    "Draft in owner tab",
  );
  await second.close();
});
