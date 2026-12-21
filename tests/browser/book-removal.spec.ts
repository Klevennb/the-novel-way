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
import { RELEASE_WIDTHS, overflow, smallTargets } from "./accessibility-audit";
import { entryOf, saved, shelfTitles, trashCommand } from "./trash-helpers";
import {
  dumpStores,
  reclaimable,
  removeCommand,
  withoutEntry,
} from "./removal-helpers";

const MOVED_AT = new Date("2026-11-20T10:00:00.000Z");
const JUST_BEFORE = new Date("2026-12-20T09:59:59.999Z");
const ELIGIBLE_AT = new Date("2026-12-20T10:00:00.000Z");
const missingHeading = (page: Page) =>
  page.getByRole("heading", { name: "This novel is not in your library" });

async function create(page: Page, title: string) {
  await page.goto("/setup.html");
  await page.getByLabel("Book title", { exact: true }).fill(title);
  await page.getByRole("button", { name: "Create book" }).click();
  await expect(prose(page)).toBeEditable();
}
async function toShelf(page: Page) {
  await page.getByRole("link", { name: "Bookshelf" }).first().click();
  await expect(page.locator("#shelf .new")).toBeVisible();
}
async function cardEntry(page: Page, title: RegExp) {
  const href = await page
    .getByRole("link", { name: title })
    .getAttribute("href");
  const entry = new URL(href ?? "", "http://x").searchParams.get("entry");
  if (!entry) throw new Error("The card is not bound to an entry");
  return entry;
}
/** Seed presentation rows and a backup reminder, as earlier visits would. */
async function seedLocalSettings(
  page: Page,
  entries: readonly string[],
  bookId: string,
) {
  await page.evaluate(
    async ({ entries, bookId }) => {
      const path = "/src/platform/browser/writing-database.ts";
      const {
        WritingDatabase,
      }: typeof import("../../src/platform/browser/writing-database") =
        await import(path);
      const db = new WritingDatabase("the-novel-way-writing");
      try {
        for (const entry of entries) {
          await db.reading.put({ id: [entry, bookId], payload: { entry } });
          await db.print.put({ id: [entry, bookId], payload: { entry } });
          localStorage.setItem(
            `the-novel-way-backup-request-v1:entry:${entry}`,
            "{}",
          );
        }
        // Only the original slot ever read rows keyed by the bare book ID.
        await db.reading.put({ id: bookId, payload: { legacy: true } });
        localStorage.setItem("the-novel-way-backup-request-v1", "{}");
      } finally {
        db.close();
      }
    },
    { entries, bookId },
  );
}
const reminders = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith("the-novel-way-backup-request-v1"))
      .sort(),
  );

test("an eligible novel is removed only after confirmation, keeping its copy and every other book", async ({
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
  await saved(page);
  const river = entryOf(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download full backup" }).click();
  const backup = {
    name: "river.novelway",
    mimeType: "application/zip",
    buffer: await readFile(await (await download).path()),
  };
  await toShelf(page);
  await page.getByRole("button", { name: "Import novel" }).click();
  await page.locator("#import-dialog input").setInputFiles(backup);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Import as a separate copy" })
    .click();
  await expect(shelfTitles(page)).toHaveText([
    "River",
    "River (imported copy)",
  ]);
  const copy = await cardEntry(page, /River \(imported copy\)/);
  await create(page, "Mountain");
  await prose(page).fill("Rock and snow");
  await saved(page);
  await toShelf(page);

  await page.clock.setFixedTime(MOVED_AT);
  await page.reload();
  await page
    .getByRole("button", { name: "Actions for River", exact: true })
    .click();
  await page.getByRole("button", { name: "Move to Trash" }).click();
  await expect(shelfTitles(page)).toHaveCount(2);
  const before = await dumpStores(page);
  const riverRow = before.library?.[JSON.stringify(river)] as {
    payload: { storageKey: string; bookId: string };
  };
  const { storageKey, bookId } = riverRow.payload;
  await seedLocalSettings(page, [river, copy], bookId);
  const seeded = await dumpStores(page);

  // Just before the retention period ends: no removal, by UI or command.
  await page.clock.setFixedTime(JUST_BEFORE);
  await page.goto("/trash.html");
  const row = page.locator("#trash li");
  await expect(row).toContainText(
    /Can be removed permanently from .*after 30 days in Trash/,
  );
  await expect(
    page.getByRole("button", { name: "Remove permanently River" }),
  ).toHaveCount(0);
  expect(await removeCommand(page, river, MOVED_AT.toISOString())).toBe(
    "RemovalRefusedError:too-soon",
  );
  expect(await dumpStores(page)).toEqual(seeded);

  await page.clock.setFixedTime(ELIGIBLE_AT);
  await page.reload();
  const remove = page.getByRole("button", {
    name: "Remove permanently River",
  });
  for (const cancel of ["Escape", "Cancel"]) {
    await remove.click();
    const dialog = page.getByRole("dialog", {
      name: "Permanently remove “River”?",
    });
    await expect(dialog).toContainText("It cannot be undone.");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    if (cancel === "Escape") await page.keyboard.press("Escape");
    else await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(await dumpStores(page)).toEqual(seeded);
  }
  await remove.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove permanently" })
    .click();
  await expect(page.locator("#trash-notice")).toContainText(
    "“River” was removed permanently.",
  );
  await expect(page.locator("#trash")).toContainText("Trash is empty.");
  await expect(
    page.getByRole("link", { name: "Bookshelf" }).last(),
  ).toBeFocused();

  // Exactly the entry's own rows are gone; pictures, its copy and Mountain stay.
  const after = await dumpStores(page);
  expect(after).toEqual(withoutEntry(seeded, river, storageKey, bookId));
  expect(after.assets).toEqual(before.assets);
  expect(Object.keys(after.books ?? {}).length).toBeGreaterThan(0);
  expect(await reclaimable(page)).toBe(0);
  // The removed slot's own and pre-library reminders go; the copy's stays.
  expect(await reminders(page)).toEqual([
    `the-novel-way-backup-request-v1:entry:${copy}`,
  ]);

  for (const view of ["writing", "reader", "print", "progress"]) {
    await page.goto(`/${view}.html?entry=${encodeURIComponent(river)}`);
    await expect(missingHeading(page)).toBeVisible();
    await expect(page.getByText("Deep water")).toHaveCount(0);
  }
  await page.goto("/");
  await expect(shelfTitles(page)).toHaveText([
    "Mountain",
    "River (imported copy)",
  ]);
  await expect(page.locator("#shelf strong img")).toHaveCount(1);
  await page.getByRole("link", { name: /River \(imported copy\)/ }).click();
  await expect(prose(page)).toContainText("Deep water");
  await expectPicturesLoaded(page, 1);
});

test("races, failures and unreadable references remove nothing", async ({
  page,
  context,
}) => {
  await create(page, "Alpha");
  await prose(page).fill("Alpha words");
  await saved(page);
  const alpha = entryOf(page);
  await toShelf(page);
  await create(page, "Beta");
  await saved(page);
  await toShelf(page);
  await page.clock.setFixedTime(MOVED_AT);
  await trashCommand(page, "moveToTrash", alpha);
  await page.clock.setFixedTime(ELIGIBLE_AT);
  const movedAt = MOVED_AT.toISOString();
  const trashed = await dumpStores(page);

  // A failure inside the committing transaction rolls everything back.
  expect(await removeCommand(page, alpha, movedAt, true)).toBe(
    "Injected failure",
  );
  expect(await dumpStores(page)).toEqual(trashed);

  // A storage error from the Trash page leaves the novel in Trash.
  await page.goto("/trash.html");
  await page.evaluate(() => {
    const remove = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete = function (
      ...args: Parameters<IDBObjectStore["delete"]>
    ) {
      if (this.name === "library")
        throw new DOMException("Full", "QuotaExceededError");
      return remove.apply(this, args);
    };
  });
  await page.getByRole("button", { name: "Remove permanently Alpha" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove permanently" })
    .click();
  await expect(page.locator("#trash-notice [role=alert]")).toContainText(
    "Could not remove the novel, so nothing was changed.",
  );
  await expect(
    page.getByRole("button", { name: "Remove permanently Alpha" }),
  ).toBeEnabled();
  expect(await dumpStores(page)).toEqual(trashed);

  // An unreadable ownership record means ownership cannot be proven.
  const association = Object.keys(trashed.associations ?? {}).find((key) =>
    JSON.stringify(trashed.associations?.[key]).includes(alpha),
  );
  if (!association) throw new Error("Alpha has no association");
  const corrupt = async (payload: unknown) =>
    page.evaluate(
      async ({ id, payload }) => {
        const path = "/src/platform/browser/writing-database.ts";
        const {
          WritingDatabase,
        }: typeof import("../../src/platform/browser/writing-database") =
          await import(path);
        const db = new WritingDatabase("the-novel-way-writing");
        await db.associations.put({ id, payload });
        db.close();
      },
      { id: JSON.parse(association) as string, payload },
    );
  await corrupt({ version: 999 });
  const damaged = await dumpStores(page);
  expect(await removeCommand(page, alpha, movedAt)).toBe(
    "Some of this novel's stored records could not be read, so nothing was removed. Download a storage diagnostic.",
  );
  expect(await dumpStores(page)).toEqual(damaged);
  await corrupt(
    (trashed.associations?.[association] as { payload: unknown }).payload,
  );

  // Restored in another tab while this tab's confirmation is open.
  await page.reload();
  await page.getByRole("button", { name: "Remove permanently Alpha" }).click();
  await trashCommand(page, "restore", alpha);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove permanently" })
    .click();
  await expect(page.locator("#trash-notice [role=alert]")).toContainText(
    "no longer in Trash, so it was not removed",
  );
  await expect(page.locator("#trash")).toContainText("Trash is empty.");
  const restored = await dumpStores(page);
  expect(
    (restored.library?.[JSON.stringify(alpha)] as { payload: unknown }).payload,
  ).toMatchObject({ trashedAt: null });

  // Moved to Trash again: a confirmation of the earlier stay is refused.
  await trashCommand(page, "moveToTrash", alpha);
  expect(await removeCommand(page, alpha, movedAt)).toBe(
    "RemovalRefusedError:changed",
  );

  // Removal reaches open tabs; late commands never retarget another book.
  await page.clock.setFixedTime(new Date("2027-02-01T00:00:00.000Z"));
  const reader = await context.newPage();
  await reader.goto(`/reader.html?entry=${encodeURIComponent(alpha)}`);
  await expect(
    reader.getByRole("heading", { name: "This novel is in Trash" }),
  ).toBeVisible();
  const watcher = await context.newPage();
  await watcher.goto("/trash.html");
  await expect(watcher.locator("#trash li")).toHaveCount(1);
  const beta = await dumpStores(page);
  const alphaRow = beta.library?.[JSON.stringify(alpha)] as {
    payload: { storageKey: string; trashedAt: string };
  };
  expect(await removeCommand(page, alpha, alphaRow.payload.trashedAt)).toBe(
    "removed",
  );
  await expect(missingHeading(reader)).toBeVisible();
  await expect(watcher.locator("#trash")).toContainText("Trash is empty.");
  expect(await removeCommand(page, alpha, alphaRow.payload.trashedAt)).toBe(
    "This novel is no longer in your library. Nothing was changed.",
  );
  const late = await page.evaluate(async (entry) => {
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
    try {
      await repository.inspect();
      return "inspected";
    } catch (error) {
      return error instanceof Error ? error.name : "unknown";
    } finally {
      repository.close();
    }
  }, alpha);
  expect(late).toBe("BookMissingError");
  expect(await dumpStores(page)).toEqual(
    withoutEntry(beta, alpha, alphaRow.payload.storageKey),
  );
  await page.goto("/");
  await expect(shelfTitles(page)).toHaveText(["Beta"]);
});

test("the removal confirmation works by keyboard without overflow or small targets", async ({
  page,
}) => {
  await create(page, "A title long enough to wrap across a narrow phone card");
  await saved(page);
  const entry = entryOf(page);
  await toShelf(page);
  await page.clock.setFixedTime(MOVED_AT);
  await trashCommand(page, "moveToTrash", entry);
  await page.clock.setFixedTime(ELIGIBLE_AT);
  await page.goto("/trash.html");
  const remove = page.getByRole("button", {
    name: /^Remove permanently A title/,
  });
  await remove.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  for (const width of RELEASE_WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    expect(await smallTargets(page)).toEqual([]);
  }
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Remove permanently" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#trash")).toContainText("Trash is empty.");
});
