import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { pauseNextSave } from "./pause-save";
import { exportTransfer, prose } from "./transfer-helpers";

const page$ = (page: Page) => page.locator("#citations");
const opener = (page: Page) =>
  page.getByRole("button", { name: "Citations and references", exact: true });
const sources = (page: Page) =>
  page$(page).getByRole("list", { name: "Sources" });
const source = (page: Page, title: string) =>
  sources(page)
    .getByRole("listitem")
    .filter({
      has: page.getByRole("heading", { name: title, exact: true }),
    });
const field = (page: Page, label: string) =>
  page$(page).getByLabel(label, { exact: true });
const saved = (page: Page) =>
  expect(
    page$(page).getByText("Citations saved", { exact: true }),
  ).toBeVisible();

async function press(target: Locator, key = "Enter") {
  await target.focus();
  await target.press(key);
}
async function createBook(page: Page, text = "Three chapter words") {
  await openBook(page);
  await page.getByRole("button", { name: "Create book", exact: true }).click();
  await prose(page).fill(text);
  await expect(page.getByRole("status")).toHaveText("Saved");
}
async function openCitations(page: Page) {
  await press(opener(page));
  await expect(
    page.getByRole("heading", { name: "Citations and references" }),
  ).toBeFocused();
}
/** Fill the form with the keyboard and submit it with Enter. */
async function addSource(
  page: Page,
  title: string,
  details: { kind?: string; creators?: string; url?: string } = {},
) {
  if (details.kind)
    await field(page, "Source type").selectOption({ label: details.kind });
  await field(page, "Title").fill(title);
  if (details.creators)
    await field(page, "Authors or creators").fill(details.creators);
  if (details.url) await field(page, "Web address").fill(details.url);
  await press(field(page, "Title"));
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

test("keyboard-only create, edit and delete keeps pending writing and survives reopening", async ({
  page,
}) => {
  await createBook(page);
  const entry = new URL(page.url()).searchParams.get("entry");
  const pause = await pauseNextSave(page);
  await prose(page).press("End");
  await page.keyboard.type(" and pending words");
  await pause.expectPaused();

  await openCitations(page);
  await expect(prose(page)).toBeHidden();
  await expect(page$(page)).toContainText("No citations yet.");
  await addSource(page, "Tide tables", {
    kind: "Website",
    creators: "Harbour Office",
    url: "https://tides.example/table",
  });
  const added = source(page, "Tide tables");
  await expect(
    added.getByRole("button", { name: "Edit “Tide tables”" }),
  ).toBeFocused();
  await expect(added).toContainText("Harbour Office");
  await expect(added.getByRole("link")).toHaveAttribute(
    "href",
    "https://tides.example/table",
  );
  await expect(page$(page)).not.toContainText("No citations yet.");
  await addSource(page, "Keeper's manual", { kind: "Book" });

  // Edit by keyboard: identity and position stay the same.
  await page.keyboard.press("Shift+Tab");
  await press(
    source(page, "Tide tables").getByRole("button", { name: /^Edit/ }),
  );
  await expect(
    page$(page).getByRole("heading", { name: "Edit citation" }),
  ).toBeFocused();
  await field(page, "Title").fill("Tide tables, 1911");
  await press(field(page, "Title"));
  await expect(sources(page).getByRole("heading").first()).toHaveText(
    "Tide tables, 1911",
  );

  // Delete, undo, then delete for good.
  await press(
    source(page, "Keeper's manual").getByRole("button", { name: /^Delete/ }),
  );
  const undo = page$(page).getByRole("button", { name: "Undo delete" });
  await expect(undo).toBeFocused();
  await expect(source(page, "Keeper's manual")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(source(page, "Keeper's manual")).toHaveCount(1);
  await press(
    source(page, "Keeper's manual").getByRole("button", { name: /^Delete/ }),
  );
  await expect(source(page, "Keeper's manual")).toHaveCount(0);

  await press(page$(page).getByRole("button", { name: "Back to writing" }));
  await expect(opener(page)).toBeFocused();
  await expect(prose(page)).toHaveText("Three chapter words and pending words");
  await pause.resume();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await openCitations(page);
  await saved(page);

  await page.reload();
  await takeControlIfNeeded(page);
  expect(new URL(page.url()).searchParams.get("entry")).toBe(entry);
  await expect(prose(page)).toHaveText("Three chapter words and pending words");
  await expect(page.locator("#word-count")).toHaveText("6 words");
  await openCitations(page);
  await expect(sources(page).getByRole("listitem")).toHaveCount(1);
  await expect(source(page, "Tide tables, 1911")).toContainText("Website");
});

test("invalid details show actionable errors and keep the typed draft", async ({
  page,
}) => {
  await createBook(page);
  await openCitations(page);
  await press(field(page, "Title"));
  await expect(
    page$(page).getByRole("alert").filter({ hasText: /\S/ }),
  ).toHaveText("Enter a title for the citation.");
  await expect(field(page, "Title")).toBeFocused();
  await addSource(page, "Survey", { url: "lighthouses.example" });
  await expect(field(page, "Web address")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(field(page, "Web address")).toBeFocused();
  await expect(page$(page)).toContainText("starting with https://");
  await expect(field(page, "Title")).toHaveValue("Survey");
  await expect(sources(page).getByRole("listitem")).toHaveCount(0);
  await field(page, "Web address").fill("javascript:alert(1)");
  await press(field(page, "Web address"));
  await expect(page$(page)).toContainText("Only web addresses starting");
  await expect(sources(page).getByRole("listitem")).toHaveCount(0);
  // The draft blocks leaving editing control until it is added or cleared.
  // Release is offered only while another tab has the book open.
  const second = await page.context().newPage();
  await openBook(second);
  await expect(
    page.getByRole("button", { name: "Release editing control" }),
  ).toBeDisabled();
  await second.close();
  await field(page, "Web address").fill("https://lighthouses.example/survey");
  await press(field(page, "Web address"));
  await expect(source(page, "Survey").getByRole("link")).toHaveAttribute(
    "href",
    "https://lighthouses.example/survey",
  );
  await expect(field(page, "Title")).toHaveValue("");
  await saved(page);
});

test("a failed save keeps citations and typed text, and retry saves them", async ({
  page,
}) => {
  await createBook(page);
  await openCitations(page);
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
  await addSource(page, "Harbour records");
  await expect(
    page$(page).getByText("Citation save failed", { exact: true }),
  ).toBeVisible();
  await expect(page$(page)).toContainText("Your citation changes are kept.");
  await field(page, "Title").fill("Typed but not added");
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download recovery copy", exact: true })
    .click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing recovery copy");
  const recovery = JSON.parse(await readFile(path, "utf8"));
  expect(recovery.book.citations[0].title).toBe("Harbour records");
  expect(recovery.unprocessedCitations.form.title).toBe("Typed but not added");
  await page.evaluate(() =>
    (window as unknown as { restorePut: () => void }).restorePut(),
  );
  await page$(page)
    .getByRole("button", { name: "Retry saving citations" })
    .click();
  await saved(page);
  await expect(field(page, "Title")).toHaveValue("Typed but not added");
  await field(page, "Title").fill("");
  await page.reload();
  await takeControlIfNeeded(page);
  await openCitations(page);
  await expect(source(page, "Harbour records")).toHaveCount(1);
});

test("read-only tabs show citations without changing them", async ({
  page,
  context,
}) => {
  await createBook(page);
  await openCitations(page);
  await addSource(page, "Port almanac");
  await saved(page);
  const second = await context.newPage();
  await openBook(second);
  await openCitations(second);
  await expect(page$(second)).toContainText(
    "Read-only. Take editing control to change citations.",
  );
  await expect(source(second, "Port almanac")).toHaveCount(1);
  await expect(
    page$(second).getByRole("button", { name: "Add citation" }),
  ).toBeDisabled();
  await expect(
    source(second, "Port almanac").getByRole("button", { name: /^Delete/ }),
  ).toBeDisabled();
  await field(page, "Title").fill("Draft in owner tab");
  await second
    .getByRole("button", { name: "Take editing control", exact: true })
    .click();
  await second
    .getByRole("button", { name: "Write in this tab", exact: true })
    .click();
  await expect(
    page$(page).getByRole("button", { name: "Add citation" }),
  ).toBeDisabled();
  await expect(field(page, "Title")).toHaveValue("Draft in owner tab");
  await second.close();
});

test("a transferred copy keeps its own citations, separate from the original", async ({
  page,
}) => {
  await createBook(page);
  await openCitations(page);
  await addSource(page, "Shared source");
  await saved(page);
  const original = page.url();
  await press(page$(page).getByRole("button", { name: "Back to writing" }));
  const file = await exportTransfer(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Import novel" }).click();
  await page.locator("#import-dialog input").setInputFiles(file);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Import as a separate copy" })
    .click();
  await page
    .locator("#shelf strong")
    .filter({ hasText: /imported copy/ })
    .click();
  await expect(prose(page)).toHaveText("Three chapter words");
  expect(page.url()).not.toBe(original);
  await openCitations(page);
  await expect(source(page, "Shared source")).toHaveCount(1);
  await press(
    source(page, "Shared source").getByRole("button", { name: /^Edit/ }),
  );
  await field(page, "Title").fill("Copy's source");
  await press(field(page, "Title"));
  await saved(page);
  await page.goto(original);
  await takeControlIfNeeded(page);
  await openCitations(page);
  await expect(source(page, "Shared source")).toHaveCount(1);
  await expect(source(page, "Copy's source")).toHaveCount(0);
});

test("restoring a whole book from a restore point brings its citations back", async ({
  page,
}) => {
  const start = Date.parse("2026-12-04T12:00:00.000Z");
  const minutes = (count: number) => start + count * 60 * 1000;
  await page.clock.setFixedTime(minutes(0));
  await createBook(page);
  await page.clock.setFixedTime(minutes(6));
  await openCitations(page);
  await addSource(page, "Lighthouse register");
  await saved(page);
  await page.clock.setFixedTime(minutes(12));
  await press(
    source(page, "Lighthouse register").getByRole("button", {
      name: /^Delete/,
    }),
  );
  await saved(page);
  const automatic = page
    .getByRole("list", { name: "Restore points, newest first" })
    .getByRole("listitem")
    .filter({ hasText: "Automatic restore point" });
  await expect(automatic).toHaveCount(3);
  // The newest point has no citation; the one before it holds the source.
  await automatic
    .nth(1)
    .getByRole("button", { name: /^Restore whole book:/ })
    .click();
  await page
    .getByRole("button", { name: "Restore this backup", exact: true })
    .click();
  await expect(page.locator("#backup")).toContainText("Backup restored.");
  await takeControlIfNeeded(page);
  await openCitations(page);
  await expect(source(page, "Lighthouse register")).toHaveCount(1);
});
