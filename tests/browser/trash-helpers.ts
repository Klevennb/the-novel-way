import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

export const shelfTitles = (page: Page) => page.locator("#shelf strong");
export const saved = (page: Page) =>
  expect(page.getByRole("status").first()).toHaveText("Saved");

/** The library entry a book page is bound to. */
export function entryOf(page: Page): string {
  const entry = new URL(page.url()).searchParams.get("entry");
  if (!entry) throw new Error("The page is not bound to a library entry");
  return entry;
}

/** Use the card actions menu, as a keyboard or pointer user would. */
export async function moveToTrash(page: Page, title: string) {
  await page.getByRole("button", { name: "Actions for " + title }).click();
  await page.getByRole("button", { name: "Move to Trash" }).click();
}

export interface StoredEntry {
  payload: unknown;
  summary: unknown;
  lastOpenedAt: unknown;
  lastEditedChapterId: unknown;
  control: unknown;
  snapshot: { active: unknown } | null;
}

/**
 * Everything stored for an entry on the bookshelf, read through the real
 * adapters. Snapshots are refused while an entry is in Trash.
 */
export async function storedEntry(
  page: Page,
  entryId: string,
): Promise<StoredEntry> {
  return page.evaluate(async (entryId) => {
    const database = "/src/platform/browser/writing-database.ts";
    const backup = "/src/platform/browser/backup-repository.ts";
    const {
      WritingDatabase,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(database);
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(backup);
    const db = new WritingDatabase("the-novel-way-writing");
    const repository = new BrowserBackupRepository(undefined, { entryId });
    try {
      const row = await db.library.get(entryId);
      if (!row) throw new Error("Missing entry row");
      const key = (row.payload as { storageKey: string }).storageKey;
      return {
        payload: row.payload,
        summary: row.summary,
        lastOpenedAt: row.lastOpenedAt,
        lastEditedChapterId: row.lastEditedChapterId,
        control: (await db.control.get(key))?.payload,
        snapshot: await repository.snapshot(),
      };
    } finally {
      repository.close();
      db.close();
    }
  }, entryId);
}

/** The raw rows of an entry, readable even while it is in Trash. */
export async function rawEntry(page: Page, entryId: string) {
  return page.evaluate(async (entryId) => {
    const database = "/src/platform/browser/writing-database.ts";
    const {
      WritingDatabase,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(database);
    const db = new WritingDatabase("the-novel-way-writing");
    try {
      const row = await db.library.get(entryId);
      const key = (row?.payload as { storageKey: string }).storageKey;
      const head = await db.heads.get(key);
      return {
        payload: row?.payload,
        summary: row?.summary,
        control: (await db.control.get(key))?.payload,
        dataset: head ? (await db.books.get(head.datasetId))?.payload : null,
        assets: await db.assets.toCollection().primaryKeys(),
      };
    } finally {
      db.close();
    }
  }, entryId);
}

/** Run a Trash command directly through the adapter. */
export async function trashCommand(
  page: Page,
  command: "moveToTrash" | "restore",
  entryId: string,
) {
  await page.evaluate(
    async ({ command, entryId }) => {
      const path = "/src/platform/browser/book-trash.ts";
      const {
        BrowserBookTrash,
      }: typeof import("../../src/platform/browser/book-trash") = await import(
        path
      );
      const trash = new BrowserBookTrash();
      try {
        await trash[command](entryId);
      } finally {
        trash.close();
      }
    },
    { command, entryId },
  );
}
