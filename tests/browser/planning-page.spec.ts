import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { backToWriting, openPlanning } from "./planning-helpers";

const planning = (page: Page) => page.getByRole("region", { name: "Planning" });
const board = (page: Page) => page.locator("#idea-board");
const maps = (page: Page) => page.locator("#mind-maps");
const opener = (page: Page) =>
  page.getByRole("button", { name: "Planning", exact: true });
const chapterText = (page: Page) =>
  page.getByRole("textbox", { name: "Chapter text", exact: true });

async function createBook(page: Page) {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await chapterText(page).fill("The lamp had been out for three nights.");
  await expect(page.getByRole("status")).toHaveText("Saved");
}
async function addCard(page: Page, title: string) {
  await board(page).getByLabel("New card title").fill(title);
  await board(page).getByLabel("New card title").press("Enter");
  await expect(
    board(page).locator(".idea-card", { hasText: title }),
  ).toHaveCount(1);
}
const heading = (page: Page, name: string) =>
  planning(page).getByRole("heading", { name, exact: true });

test("Planning opens from the writing header, keeps its address and returns to the chapter", async ({
  page,
}) => {
  await createBook(page);
  // The writing page no longer carries the planning tools.
  await expect(board(page)).toBeHidden();
  await expect(maps(page)).toBeHidden();

  await opener(page).click();
  await expect(planning(page)).toBeVisible();
  await expect(opener(page)).toHaveAttribute("aria-pressed", "true");
  await expect(chapterText(page)).toBeHidden();
  await expect(heading(page, "Idea board")).toBeFocused();
  await expect(heading(page, "Mind maps")).toBeVisible();
  expect(new URL(page.url()).hash).toBe("#planning");
  // The save bar stays in view, so planning edits show their save state.
  await expect(page.locator("#save-status")).toHaveText("Saved");

  await addCard(page, "Keeper");
  await expect(page.locator("#save-status")).toHaveText("Saved");
  await page.reload();
  await expect(planning(page)).toBeVisible();
  await expect(heading(page, "Idea board")).toBeFocused();
  await expect(
    board(page).locator(".idea-card", { hasText: "Keeper" }),
  ).toHaveCount(1);

  // Citations takes the writing page's place too, one page at a time.
  await page
    .getByRole("button", { name: "Citations and references", exact: true })
    .click();
  await expect(planning(page)).toBeHidden();
  await expect(opener(page)).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("heading", { name: "Citations and references" }),
  ).toBeFocused();
  await opener(page).click();
  await expect(
    page.getByRole("heading", { name: "Citations and references" }),
  ).toBeHidden();

  await planning(page)
    .getByRole("button", { name: "Back to writing", exact: true })
    .click();
  await expect(planning(page)).toBeHidden();
  await expect(opener(page)).toBeFocused();
  await expect(chapterText(page)).toHaveText(
    "The lamp had been out for three nights.",
  );
  expect(new URL(page.url()).hash).toBe("");
  // Focus mode is for the chapter, so it is offered only from writing.
  await page.getByRole("button", { name: "Focus mode", exact: true }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-focus", "on");
});

test("connections and trash appear only when they hold something", async ({
  page,
}) => {
  await createBook(page);
  await openPlanning(page);
  for (const name of ["Connections", "Board trash", "Map trash"])
    await expect(heading(page, name)).toBeHidden();

  await addCard(page, "Keeper");
  await expect(heading(page, "Connections")).toBeHidden();
  await addCard(page, "Lighthouse");
  await expect(heading(page, "Connections")).toBeVisible();
  await expect(board(page).getByText("Change a connection")).toBeHidden();
  await board(page).getByLabel("From card").selectOption({ label: "Keeper" });
  await board(page).getByLabel("To card").selectOption({ label: "Lighthouse" });
  await board(page).getByRole("button", { name: "Connect cards" }).click();
  await expect(board(page).getByText("Change a connection")).toBeVisible();
  await expect(heading(page, "Board trash")).toBeHidden();

  await board(page).locator(".idea-card", { hasText: "Lighthouse" }).click();
  await board(page).getByRole("button", { name: "Remove card" }).click();
  await expect(heading(page, "Board trash")).toBeVisible();
  // The connection went with its card, and one card cannot be connected.
  await expect(heading(page, "Connections")).toBeHidden();
  await board(page)
    .getByRole("button", { name: "Restore character card Lighthouse" })
    .click();
  await expect(heading(page, "Board trash")).toBeHidden();
  await expect(board(page).getByText("Change a connection")).toBeVisible();

  await maps(page).getByLabel("New map name").fill("Plot");
  await maps(page).getByLabel("Central topic").fill("Arrival");
  await maps(page).getByLabel("New map name").press("Enter");
  await maps(page).getByLabel("New branch title").fill("Storm");
  await maps(page).getByLabel("New branch title").press("Enter");
  await expect(heading(page, "Map trash")).toBeHidden();
  await maps(page).locator(".mind-map-node", { hasText: "Storm" }).click();
  await maps(page)
    .getByRole("button", { name: "Remove branch", exact: true })
    .click();
  await expect(heading(page, "Map trash")).toBeVisible();
  await expect(page.locator("#save-status")).toHaveText("Saved");
});

test("a mind map node copied to the idea board stays there after writing and a reload", async ({
  page,
}) => {
  await createBook(page);
  await openPlanning(page);
  await maps(page).getByLabel("New map name").fill("Plot");
  await maps(page).getByLabel("Central topic").fill("Arrival");
  await maps(page).getByLabel("New map name").press("Enter");
  await maps(page)
    .getByRole("button", { name: "Copy to idea board", exact: true })
    .click();
  await expect(
    board(page).locator(".idea-card", { hasText: "Arrival" }),
  ).toHaveCount(1);
  await backToWriting(page);
  await chapterText(page).press("End");
  await page.keyboard.type(" The storm came in.");
  await expect(page.locator("#save-status")).toHaveText("Saved");
  await page.reload();
  await openPlanning(page);
  await expect(
    board(page).locator(".idea-card", { hasText: "Arrival" }),
  ).toHaveCount(1);
});
