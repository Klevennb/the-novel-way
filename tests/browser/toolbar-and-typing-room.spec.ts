import type { Locator, Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";

const PHONE = { width: 360, height: 640 };
const TYPING_ROOM_LINES = 3;
const GROUPS = {
  "Text style": ["Bold", "Italic"],
  History: ["Undo", "Redo"],
  "Block type": [
    "Paragraph",
    "Heading 1",
    "Heading 2",
    "Heading 3",
    "Quotation",
  ],
  Insert: ["Scene break", "Insert footnote", "Cite source"],
} as const;

const toolbar = (page: Page) =>
  page.getByRole("group", { name: "Formatting controls", exact: true });
const saved = (page: Page) =>
  expect(page.locator("#save-status")).toHaveText("Saved");

async function createBook(page: Page, text = "Start.") {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill(text);
  await saved(page);
}

/** Each button's row, by its top edge, in the order the groups list them. */
function rows(page: Page) {
  return toolbar(page).evaluate((bar) =>
    [...bar.querySelectorAll<HTMLElement>(":scope > [role=group]")].map(
      (group) => ({
        name: group.getAttribute("aria-label"),
        tops: [...group.querySelectorAll("button")].map((button) =>
          Math.round(button.getBoundingClientRect().top),
        ),
      }),
    ),
  );
}

/** Space between the caret and the window's bottom, and the line height. */
function caretRoom(page: Page) {
  return page.evaluate(() => {
    const range = getSelection()?.getRangeAt(0);
    const rect = range?.getClientRects()[0] ?? range?.getBoundingClientRect();
    const text = document.querySelector<HTMLElement>(".ProseMirror");
    return {
      bottom: rect?.bottom ?? 0,
      room: innerHeight - (rect?.bottom ?? 0),
      line: text ? Number.parseFloat(getComputedStyle(text).lineHeight) : 0,
    };
  });
}

async function typeLines(page: Page, count: number) {
  await prose(page).click();
  await page.keyboard.press("Control+End");
  for (let line = 0; line < count; line++) {
    await page.keyboard.press("Enter");
    await page.keyboard.type(`Line ${line} of the harbour log.`);
  }
}

async function expectTypingRoom(page: Page) {
  const { bottom, room, line } = await caretRoom(page);
  expect(bottom).toBeGreaterThan(0);
  expect(room).toBeGreaterThanOrEqual(line * TYPING_ROOM_LINES - 2);
  // Only as far as the room needs, not the whole window.
  expect(room).toBeLessThan(line * (TYPING_ROOM_LINES + 2));
}

const pageScroll = (page: Page) =>
  page.evaluate(() => Math.round(window.scrollY));

/** Scroll the window so `target` sits just above its bottom edge. */
async function nearBottom(page: Page, target: Locator) {
  await target.evaluate((element) => {
    const { bottom } = element.getBoundingClientRect();
    scrollBy({ top: bottom - innerHeight + 12, behavior: "instant" });
  });
  const box = await target.boundingBox();
  const height = page.viewportSize()?.height ?? 0;
  if (!box) throw new Error("The target has no box to click.");
  expect(box.y + box.height).toBeGreaterThan(height - 40);
}

test.describe("formatting toolbar on a phone", () => {
  test.use({ viewport: PHONE });

  test("groups the actions and wraps whole groups", async ({ page }) => {
    await createBook(page);
    for (const [name, labels] of Object.entries(GROUPS)) {
      const group = toolbar(page).getByRole("group", { name, exact: true });
      await expect(group.getByRole("button")).toHaveText([...labels]);
    }
    const layout = await rows(page);
    const rowOf = (name: string) => layout.find((g) => g.name === name)?.tops;
    // Text style and history share the first row; each stays whole.
    const text = rowOf("Text style") ?? [];
    const history = rowOf("History") ?? [];
    expect(new Set([...text, ...history]).size).toBe(1);
    // Groups follow one another down the page without interleaving.
    const order = layout.flatMap((g) => g.tops);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBeLessThanOrEqual(5);
    // Nothing runs off the side of the window.
    const overflow = await toolbar(page).evaluate(
      (bar) => bar.scrollWidth - bar.clientWidth,
    );
    expect(overflow).toBe(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(PHONE.width);
  });

  test("keeps three lines below the line being typed", async ({ page }) => {
    await createBook(page);
    await typeLines(page, 24);
    await expectTypingRoom(page);
    // A click near the bottom of the window places the caret and stays put.
    const last = prose(page).locator("p").last();
    await nearBottom(page, last);
    const placed = await pageScroll(page);
    await last.click();
    await expect(prose(page)).toBeFocused();
    expect(await pageScroll(page)).toBe(placed);
  });
});

test("focus mode keeps the room at the largest text size", async ({ page }) => {
  await createBook(page);
  await page.getByText("Writing preferences", { exact: true }).click();
  for (const [label, value] of [
    ["Writing size (px)", "36"],
    ["Writing line height", "3"],
  ] as const) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill(value);
    await field.press("Tab");
  }
  await expect(prose(page)).toHaveCSS("line-height", "108px");
  await page.getByRole("button", { name: "Focus mode", exact: true }).click();
  await typeLines(page, 12);
  await expectTypingRoom(page);
});

test.describe("marker clicks at the bottom of the window", () => {
  test.use({ viewport: { width: 1024, height: 640 } });

  async function press(target: Locator) {
    await target.focus();
    await target.press("Enter");
  }

  /** A long chapter ending in a footnote and a citation reference. */
  async function markedChapter(page: Page) {
    await createBook(page, "The tide turned early.");
    await typeLines(page, 14);
    // A quick burst of typing queues saves; let them finish first.
    await expect(page.locator("#save-status")).toHaveText("Saved", {
      timeout: 30_000,
    });
    await press(page.locator("#footnote-button"));
    const footnote = page.locator("#footnote-dialog");
    await footnote.getByLabel("Footnote text", { exact: true }).fill("Tables");
    await press(footnote.getByRole("button", { name: "Save footnote" }));
    await expect(footnote).not.toBeVisible();
    await press(page.locator("#cite-button"));
    const citation = page.locator("#citation-dialog");
    await press(citation.getByRole("button", { name: "Add a citation" }));
    const sources = page.locator("#citations");
    await sources
      .getByLabel("Authors or creators", { exact: true })
      .fill("Harbour Office");
    const title = sources.getByLabel("Title", { exact: true });
    await title.fill("Harbour tables");
    await press(title);
    await press(sources.getByRole("button", { name: "Back to writing" }));
    await press(citation.getByRole("button", { name: "Insert citation" }));
    await expect(citation).not.toBeVisible();
    await saved(page);
  }

  /** A click near the window's bottom opens that marker and never scrolls. */
  async function clickOpens(page: Page, marker: Locator, heading: string) {
    const dialog = page.locator(
      heading.startsWith("Citation") ? "#citation-dialog" : "#footnote-dialog",
    );
    await nearBottom(page, marker);
    const before = await pageScroll(page);
    await marker.click();
    await expect(dialog.getByRole("heading", { name: heading })).toBeVisible();
    expect(await pageScroll(page)).toBe(before);
    return dialog;
  }
  async function close(page: Page, dialog: Locator) {
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
  }

  test("a read-only tab opens the marker under the pointer", async ({
    page,
    context,
  }) => {
    await markedChapter(page);
    const reader = await context.newPage();
    await reader.setViewportSize({ width: 1024, height: 640 });
    await openBook(reader);
    const markers = prose(reader).locator(".footnote-marker");
    await expect(markers).toHaveText(["Footnote 1", "Citation 2"]);
    const footnote = await clickOpens(reader, markers.first(), "Footnote 1");
    await expect(footnote).toContainText("Read-only.");
    await close(reader, footnote);
    const citation = await clickOpens(reader, markers.last(), "Citation 2");
    await expect(citation).toContainText("Read-only.");
    await close(reader, citation);
  });

  test("the writing tab opens the marker under the pointer", async ({
    page,
  }) => {
    await markedChapter(page);
    const markers = prose(page).locator(".footnote-marker");
    await close(page, await clickOpens(page, markers.first(), "Footnote 1"));
    await close(page, await clickOpens(page, markers.last(), "Citation 2"));
  });
});
