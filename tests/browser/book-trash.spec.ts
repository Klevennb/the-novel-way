import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import {
  activate,
  addPicture,
  expectPicturesLoaded,
  pngFile,
  prose,
} from "./transfer-helpers";
import { brainstorm } from "./release-helpers";
import { RELEASE_WIDTHS, overflow, smallTargets } from "./accessibility-audit";
import {
  entryOf,
  moveToTrash,
  rawEntry,
  saved,
  shelfTitles,
  storedEntry,
  trashCommand,
} from "./trash-helpers";

const MOVED_AT = new Date("2026-12-20T10:00:00.000Z");
async function toShelf(page: Page) {
  await page.getByRole("link", { name: "Bookshelf" }).first().click();
  await expect(page.locator("#shelf .new")).toBeVisible();
}
const trashHeading = (page: Page) =>
  page.getByRole("heading", { name: "This novel is in Trash" });

async function create(page: Page, title: string) {
  await page.goto("/setup.html");
  await page.getByLabel("Book title", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(prose(page)).toBeEditable();
}

test("Trash keeps the whole workspace and restores the same entry after reload", async ({
  page,
}) => {
  await create(page, "River");
  await prose(page).fill("Deep water");
  await activate(page, "Add chapter note");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("River note");
  await addPicture(page, pngFile(), "River light");
  await page.getByLabel(/Upload cover/).setInputFiles(pngFile("cover.png"));
  await brainstorm(page);
  await saved(page);
  const river = entryOf(page);
  await toShelf(page);
  await create(page, "Mountain");
  await prose(page).fill("Rock and snow");
  await saved(page);
  const mountain = entryOf(page);
  await toShelf(page);
  const before = await storedEntry(page, river);
  const other = await storedEntry(page, mountain);

  await page.clock.setFixedTime(MOVED_AT);
  await page.reload();
  await moveToTrash(page, "River");
  await expect(page.locator("#shelf-notice")).toContainText(
    "“River” moved to Trash.",
  );
  await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
  await expect(shelfTitles(page)).toHaveText(["Mountain"]);
  await page.getByRole("searchbox").fill("River");
  await expect(page.locator(".no-matches")).toContainText("No novels match");

  const trashed = await rawEntry(page, river);
  expect(trashed.payload).toEqual({
    ...(before.payload as object),
    version: 2,
    trashedAt: MOVED_AT.toISOString(),
  });
  expect(trashed.summary).toEqual(before.summary);
  expect(trashed.dataset).toEqual(before.snapshot?.active);
  // Cleanup keeps the trashed novel's picture and cover files.
  const kept = await page.evaluate(async () => {
    const path = "/src/platform/browser/storage-maintenance.ts";
    const {
      BrowserStorageMaintenance,
    }: typeof import("../../src/platform/browser/storage-maintenance") =
      await import(path);
    const maintenance = new BrowserStorageMaintenance();
    try {
      return await maintenance.reclaimPictures("2099-01-01T00:00:00.000Z");
    } finally {
      maintenance.close();
    }
  });
  expect(kept.count).toBe(0);
  expect((await rawEntry(page, river)).assets).toEqual(trashed.assets);

  await page.reload();
  await expect(shelfTitles(page)).toHaveText(["Mountain"]);
  await page.getByRole("link", { name: "Trash", exact: true }).click();
  await expect(page).toHaveURL(/trash\.html$/);
  const row = page.locator("#trash li");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("River");
  await expect(row).toContainText("Moved to Trash");
  await page.getByRole("button", { name: "Restore River" }).click();
  await expect(page.locator("#trash-notice")).toContainText(
    "“River” is back on your bookshelf.",
  );
  await expect(page.locator("#trash")).toContainText("Trash is empty.");
  await expect(page.getByRole("link", { name: "Open novel" })).toBeFocused();

  const after = await storedEntry(page, river);
  expect(after.snapshot).toEqual(before.snapshot);
  expect(after.summary).toEqual(before.summary);
  expect(after.lastOpenedAt).toEqual(before.lastOpenedAt);
  expect(after.lastEditedChapterId).toEqual(before.lastEditedChapterId);
  expect(after.payload).toEqual({
    ...(before.payload as object),
    version: 2,
    trashedAt: null,
  });
  expect(await storedEntry(page, mountain)).toEqual(other);

  await page.goto("/");
  await expect(shelfTitles(page)).toHaveText(["Mountain", "River"]);
  await expect(page.locator("#shelf strong img")).toHaveCount(1);
  await page.getByRole("link", { name: /River/ }).click();
  await expect(prose(page)).toContainText("Deep water");
  await expectPicturesLoaded(page, 1);
  expect(entryOf(page)).toBe(river);
});

test("Undo restores from the bookshelf and failed commands change nothing", async ({
  page,
}) => {
  await create(page, "Fragile");
  await saved(page);
  const entry = entryOf(page);
  await toShelf(page);
  const before = await rawEntry(page, entry);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "control")
        throw new DOMException("Full", "QuotaExceededError");
      return put.apply(this, args);
    };
  });
  await moveToTrash(page, "Fragile");
  await expect(page.locator("#shelf-notice [role=alert]")).toHaveText(
    /Could not move the novel to Trash. Nothing was changed./,
  );
  await expect(shelfTitles(page)).toHaveText(["Fragile"]);
  // The library row written first in the transaction was rolled back too.
  expect(await rawEntry(page, entry)).toEqual(before);

  await page.reload();
  await moveToTrash(page, "Fragile");
  await expect(shelfTitles(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#shelf-notice")).toContainText(
    "“Fragile” is back on your bookshelf.",
  );
  await expect(shelfTitles(page)).toHaveText(["Fragile"]);
  await expect(page.getByRole("link", { name: /Fragile/ })).toBeFocused();

  await trashCommand(page, "moveToTrash", entry);
  await page.goto("/trash.html");
  await page.evaluate(() => {
    const update = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "control")
        throw new DOMException("Full", "QuotaExceededError");
      return update.apply(this, args);
    };
  });
  const trashed = await rawEntry(page, entry);
  await page.getByRole("button", { name: "Restore Fragile" }).click();
  await expect(page.locator("#trash-notice [role=alert]")).toContainText(
    "It is still in Trash",
  );
  await expect(
    page.getByRole("button", { name: "Restore Fragile" }),
  ).toBeEnabled();
  expect(await rawEntry(page, entry)).toEqual(trashed);
});

test("an open writer blocks Trash; stale tabs and every book page are fenced", async ({
  page,
  context,
}) => {
  await create(page, "Contested");
  await prose(page).fill("Kept words");
  await saved(page);
  const entry = entryOf(page);
  const watcher = await context.newPage();
  await watcher.goto(page.url());
  await expect(prose(watcher)).not.toBeEditable();
  // A stale observation from before the Trash change.
  await watcher.evaluate(async (entry) => {
    const path = "/src/platform/browser/writing-repository.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(path);
    const repository = new BrowserWritingRepository(
      undefined,
      undefined,
      entry,
    );
    const observation = await repository.inspect();
    Object.assign(window, { staleRepository: repository, observation });
  }, entry);
  await page.evaluate(async () => {
    const path = "/src/platform/browser/writing-repository.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(path);
    const save = BrowserWritingRepository.prototype.save;
    BrowserWritingRepository.prototype.save = async function (...args) {
      await new Promise<void>((resolve) =>
        window.addEventListener("resume-save", () => resolve(), { once: true }),
      );
      return save.apply(this, args);
    };
  });
  await prose(page).fill("In-flight words");
  await expect(page.getByRole("status").first()).toHaveText(/Saving/);

  const shelf = await context.newPage();
  await shelf.goto("/");
  await moveToTrash(shelf, "Contested");
  await expect(shelf.locator("#shelf-notice [role=alert]")).toContainText(
    "open for writing in another tab",
  );
  await expect(shelfTitles(shelf)).toHaveText(["Contested"]);

  await page.evaluate(() => window.dispatchEvent(new Event("resume-save")));
  await saved(page);
  await toShelf(page);
  await moveToTrash(shelf, "Contested");
  await expect(shelfTitles(shelf)).toHaveCount(0);

  await expect(watcher.locator("body")).toContainText(
    "moved to Trash in another tab",
  );
  const claim = () =>
    watcher.evaluate(async () => {
      const { staleRepository, observation } = window as unknown as {
        staleRepository: import("../../src/platform/browser/writing-repository").BrowserWritingRepository;
        observation: import("../../src/features/book").WritingObservation;
      };
      try {
        await staleRepository.claim({
          revision: (observation.raw as { revision: number }).revision,
          control: observation.control,
        });
        return "claimed";
      } catch (error) {
        return error instanceof Error ? error.name : "unknown";
      }
    });
  expect(await claim()).toBe("BookInTrashError");

  for (const view of ["writing", "reader", "print", "progress"]) {
    await shelf.goto(`/${view}.html?entry=${encodeURIComponent(entry)}`);
    await expect(trashHeading(shelf)).toBeVisible();
    await expect(shelf.getByRole("link", { name: "Open Trash" })).toBeVisible();
  }
  const refusals = await shelf.evaluate(async (entryId) => {
    const backup = "/src/platform/browser/backup-repository.ts";
    const reading = "/src/platform/browser/reading-store.ts";
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(backup);
    const {
      BrowserReadingStore,
    }: typeof import("../../src/platform/browser/reading-store") = await import(
      reading
    );
    const name = (error: unknown) =>
      error instanceof Error ? error.name : "unknown";
    const repository = new BrowserBackupRepository(undefined, { entryId });
    const store = new BrowserReadingStore(undefined, entryId);
    try {
      return [
        await repository.snapshot().then(() => "read", name),
        await repository.history().then(() => "read", name),
        await store.load("any").then(() => "read", name),
      ];
    } finally {
      repository.close();
      store.close();
    }
  }, entry);
  expect(refusals).toEqual([
    "BookInTrashError",
    "BookInTrashError",
    "BookInTrashError",
  ]);

  // The progress page shows the novel again once it is restored elsewhere.
  await trashCommand(page, "restore", entry);
  await expect(trashHeading(shelf)).toBeHidden();
  // Restoring advanced the generation again, so the stale claim stays fenced.
  expect(await claim()).toBe("WritingConflictError");
  await page.goto(`/writing.html?entry=${encodeURIComponent(entry)}`);
  await expect(prose(page)).toHaveText("In-flight words");
  await expect(prose(page)).toBeEditable();
});

test("an import matching a trashed novel needs restoration or adds an independent copy", async ({
  page,
}) => {
  await create(page, "Echo");
  await prose(page).fill("Original voice");
  await saved(page);
  const original = entryOf(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download full backup" }).click();
  const file = {
    name: "echo.novelway",
    mimeType: "application/zip",
    buffer: await readFile(await (await download).path()),
  };
  await toShelf(page);
  await moveToTrash(page, "Echo");
  await expect(shelfTitles(page)).toHaveCount(0);
  const trashed = await rawEntry(page, original);

  await page.getByRole("button", { name: "Import novel" }).click();
  await page.locator("#import-dialog input").setInputFiles(file);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Echo is in Trash.");
  await expect(dialog.getByText("Open existing novel")).toHaveCount(0);
  await expect(
    dialog.getByRole("link", { name: "Restore from Trash — Echo" }),
  ).toHaveAttribute("href", "/trash.html");
  await dialog
    .getByRole("button", { name: "Import as a separate copy" })
    .click();
  await expect(shelfTitles(page)).toHaveText(["Echo (imported copy)"]);
  expect(await rawEntry(page, original)).toEqual(trashed);

  await page.getByRole("link", { name: /Echo \(imported copy\)/ }).click();
  await expect(prose(page)).toHaveText("Original voice");
  expect(entryOf(page)).not.toBe(original);
  await page.goto("/trash.html");
  await expect(page.locator("#trash li")).toHaveCount(1);
  await expect(page.locator("#trash li")).toContainText("Echo");
});

test("card menus and book Trash work by keyboard without overflow or small targets", async ({
  page,
}) => {
  await create(page, "A title long enough to wrap across a narrow phone card");
  await saved(page);
  await toShelf(page);
  const actions = page.getByRole("button", { name: /^Actions for A title/ });
  await actions.focus();
  await page.keyboard.press("Enter");
  await expect(actions).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Move to Trash" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(actions).toHaveAttribute("aria-expanded", "false");
  await expect(actions).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Move to Trash" }),
  ).toBeHidden();
  await page.keyboard.press("Enter");
  for (const width of RELEASE_WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
  }
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
  await page.goto("/trash.html");
  for (const width of RELEASE_WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
  }
  await page.getByRole("button", { name: /^Restore A title/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Open novel" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(prose(page)).toBeEditable();
});
