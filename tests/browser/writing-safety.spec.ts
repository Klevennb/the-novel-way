import type { Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { prose } from "./transfer-helpers";
import {
  breakBookSaves,
  repairBookSaves,
  retrySaveAfterRepair,
} from "./storage-failure";

const status = (page: Page) => page.locator("#save-status");

async function createBook(page: Page, text = "The tide turned early.") {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill(text);
  await expect(status(page)).toHaveText("Saved");
}

test("one save announcement covers text and notes, and Retry returns to the cursor", async ({
  page,
}) => {
  await createBook(page, "The tide.");
  await breakBookSaves(page);
  const editor = prose(page);
  await editor.press("End");
  await editor.press("ArrowLeft");
  const announcements = await page.evaluateHandle(() => {
    const messages: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.textContent) messages.push(node.textContent);
        }
      }
    });
    for (const region of document.querySelectorAll(
      ':is(#save-bar, #notes-region) :is([role=status],[role=alert],[aria-live]):not([aria-live="off"])',
    ))
      observer.observe(region, { childList: true, subtree: true });
    return messages;
  });
  await page.keyboard.type(" rose");
  await expect(status(page)).toHaveText("Save failed");
  await expect(page.locator("#save-error")).toContainText("Free up space");
  await page.locator("#retry").focus();
  await retrySaveAfterRepair(page);
  await expect(status(page)).toHaveText("Saved");
  await expect(editor).toBeFocused();
  await page.keyboard.type(" again");
  await expect(editor).toHaveText("The tide rose again.");
  await expect(status(page)).toHaveText("Saved");
  await page
    .getByRole("button", { name: "Add chapter note", exact: true })
    .click();
  await expect(status(page)).toHaveText("Saved");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("Check the tide.");
  await expect(status(page)).toHaveText("Saved");
  expect(await announcements.jsonValue()).toEqual([
    "Saving…",
    expect.stringContaining("Free up space"),
    "Saving…",
    "Changes saved.",
    "Saving…",
    "Saving…",
    "Saving…",
  ]);
});

test("autosave keeps trying after a failure, and the failure stays in view", async ({
  page,
}) => {
  await createBook(page);
  await breakBookSaves(page, "UnknownError");
  await prose(page).fill("Kept through a storage failure.");
  await expect(status(page)).toHaveText("Save failed");
  const bar = page.locator("#save-bar");
  await expect(bar).toHaveAttribute("data-state", "failed");
  await expect(page.locator("#save-retry-note")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Retry save", exact: true }),
  ).toBeVisible();
  // At the end of the book, the failure and its recovery actions still show.
  await page.evaluate(() =>
    document.querySelector("#app > .help")?.scrollIntoView({ block: "end" }),
  );
  await expect(page.locator("#app > .help")).toBeInViewport();
  await expect(bar).toBeInViewport();
  await expect(
    bar.getByRole("button", { name: "Download recovery copy", exact: true }),
  ).toBeInViewport();
  // The next change saves again on its own, without Retry.
  await repairBookSaves(page);
  await prose(page).fill("Kept through a storage failure, then saved.");
  await expect(status(page)).toHaveText("Saved");
  await expect(bar).toHaveAttribute("data-state", "editable");
  await page.reload();
  await expect(prose(page)).toHaveText(
    "Kept through a storage failure, then saved.",
  );
});

test("a failed save is retried automatically once storage recovers", async ({
  page,
}) => {
  await createBook(page);
  await breakBookSaves(page, "UnknownError");
  await prose(page).fill("Saved without pressing Retry.");
  await expect(status(page)).toHaveText("Save failed");
  await repairBookSaves(page);
  // The first automatic retry waits five seconds.
  await expect(status(page)).toHaveText("Saved", { timeout: 9_000 });
  await expect(page.locator("#save-retry-note")).toBeHidden();
  await page.reload();
  await expect(prose(page)).toHaveText("Saved without pressing Retry.");
});

test("a read-only tab says so above the text and takeover returns to it", async ({
  page,
  context,
}) => {
  await createBook(page);
  const second = await context.newPage();
  await openBook(second);
  const notice = second.locator("#access-notice");
  await expect(notice).toHaveAttribute("data-access", "read-only");
  await expect(notice).toContainText("nothing typed here is saved");
  await expect(second.locator("#writing-page")).toHaveAttribute(
    "data-access",
    "read-only",
  );
  const takeover = notice.getByRole("button", {
    name: "Take editing control",
    exact: true,
  });
  await expect(takeover).toBeVisible();
  // The notice sits before the chapter text in reading and focus order.
  const before = await takeover.evaluate(
    (button) =>
      !!(
        button.compareDocumentPosition(
          document.querySelector('[aria-label="Chapter text"]') as Node,
        ) & Node.DOCUMENT_POSITION_FOLLOWING
      ),
  );
  expect(before).toBe(true);
  await takeover.click();
  await second
    .getByRole("button", { name: "Write in this tab", exact: true })
    .click();
  await expect(prose(second)).toBeFocused();
  await expect(notice).toHaveAttribute("data-access", "editable");
});

test("an unfinished writing preference keeps the editor and the last setting", async ({
  page,
}) => {
  await createBook(page);
  await page.getByText("Writing preferences", { exact: true }).click();
  const size = page.getByLabel("Writing size (px)");
  await size.fill("");
  await expect(page.locator("#preference-message")).toContainText(
    "Writing size (px) must be a number from 12 to 36",
  );
  await expect(size).toHaveAttribute("aria-invalid", "true");
  await expect(prose(page)).toBeVisible();
  await expect(page.locator("#feature-error")).toBeHidden();
  await expect(page.getByLabel("Current chapter")).toBeEnabled();
  await size.fill("4");
  await expect(prose(page)).toBeVisible();
  await size.press("Tab");
  await expect(size).toHaveValue("18");
  await expect(page.locator("#preference-message")).toHaveText("");
  await size.fill("20");
  await expect(status(page)).toHaveText("Saved");
  await page.reload();
  await page.getByText("Writing preferences", { exact: true }).click();
  await expect(page.getByLabel("Writing size (px)")).toHaveValue("20");
});

test("Escape never throws away a typed footnote or picture description", async ({
  page,
}) => {
  await createBook(page);
  await prose(page).focus();
  await page.keyboard.press("End");
  await page.locator("#footnote-button").click();
  const footnote = page.locator("#footnote-dialog");
  await page.keyboard.type("A source worth keeping");
  for (let press = 0; press < 5; press++) await page.keyboard.press("Escape");
  await expect(footnote).toBeVisible();
  await expect(footnote.getByLabel("Footnote text")).toHaveValue(
    "A source worth keeping",
  );
  await footnote.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(footnote).toBeHidden();

  await page.getByRole("button", { name: "Insert picture…" }).click();
  const upload = page.locator("[data-upload]");
  await upload.getByLabel(/^Alt text/).fill("A harbour at dawn");
  for (let press = 0; press < 5; press++) await page.keyboard.press("Escape");
  await expect(upload).toBeVisible();
  await expect(upload.getByRole("alert").first()).toContainText(
    "choose Cancel to discard",
  );
  await expect(upload.getByLabel(/^Alt text/)).toHaveValue("A harbour at dawn");
  await upload.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(upload).toBeHidden();
  // With nothing typed, Escape still closes at once.
  await page.getByRole("button", { name: "Insert picture…" }).click();
  await page.keyboard.press("Escape");
  await expect(upload).toBeHidden();
});

test("switching chapters applies a typed chapter title instead of locking", async ({
  page,
}) => {
  await createBook(page);
  await page.getByText("Organize chapters", { exact: true }).click();
  await page.getByLabel("New chapter title", { exact: true }).fill("Second");
  await page
    .getByRole("button", { name: "Create chapter", exact: true })
    .click();
  const current = page.getByLabel("Current chapter");
  await current.selectOption({ label: "Chapter 1" });
  await page.getByLabel("Chapter title", { exact: true }).fill("Harbour");
  await expect(current).toBeEnabled();
  await current.selectOption({ label: "Second" });
  await expect(page.locator("#chapter-heading")).toHaveText("Second");
  await expect(current.locator("option").first()).toHaveText("Harbour");
  await expect(status(page)).toHaveText("Saved");
  // Leaving after typing a title does not ask to keep anything.
  await page
    .getByLabel("Chapter title", { exact: true })
    .fill("Second, renamed");
  await page.getByRole("link", { name: "Bookshelf" }).click();
  await expect(page).toHaveURL(/\/(index\.html)?(\?.*)?$/);
});
