import { readFile } from "node:fs/promises";
import { decodeBackup, encodeBackup } from "../../src/features/recovery";
import { defaultReadingState } from "../../src/features/reader";
import { defaultPrintLayout } from "../../src/features/print/content";
import { unzipSync, zipSync } from "fflate";
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";
import {
  assetBytes,
  startBook,
  addPicture,
  pngFile,
  expectPicturesLoaded,
  prose,
  type ChosenFile,
} from "./transfer-helpers";

async function backup(page: Page) {
  await startBook(page);
  await addPicture(page, pngFile(), "Coastal light");
  await expect(page.getByRole("status")).toHaveText("Saved");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download full backup" }).click();
  const buffer = await readFile(await (await download).path());
  return { name: "book.novelway", mimeType: "application/zip", buffer };
}
async function choose(page: Page, file: ChosenFile) {
  await page.getByRole("button", { name: "Import novel" }).click();
  await page.locator("#import-dialog input").setInputFiles(file);
}
const cards = (page: Page) => page.locator("#shelf strong");
test("a fresh profile receives the full manuscript, history, picture bytes and settings", async ({
  page,
  browser,
}) => {
  const file = await backup(page);
  const snapshot = await decodeBackup(file.buffer);
  snapshot.reading = defaultReadingState();
  snapshot.print = defaultPrintLayout;
  snapshot.recovery.push({
    id: crypto.randomUUID(),
    saved: snapshot.active,
    createdAt: "2026-12-01T12:00:00.000Z",
    reason: "pre-restore",
  });
  const target = await browser.newPage();
  try {
    await target.goto("http://127.0.0.1:4173/");
    await choose(target, {
      ...file,
      buffer: Buffer.from(await encodeBackup(snapshot)),
    });
    await target.getByRole("button", { name: "Add novel" }).click();
    await expect(cards(target)).toHaveCount(1);
    const href = await target
      .locator("#shelf a:not(.new)")
      .getAttribute("href");
    const imported = await target.evaluate(async (href) => {
      const path = "/src/platform/browser/backup-repository.ts";
      const {
        BrowserBackupRepository,
      }: typeof import("../../src/platform/browser/backup-repository") =
        await import(path);
      const entryId = new URL(href ?? "", location.href).searchParams.get(
        "entry",
      );
      if (!entryId) throw new Error("Missing entry");
      const repo = new BrowserBackupRepository(undefined, { entryId });
      try {
        return await repo.snapshot();
      } finally {
        repo.close();
      }
    }, href);
    expect(imported?.active.book).toEqual(snapshot.active.book);
    expect(imported?.reading).toEqual(snapshot.reading);
    expect(imported?.print).toEqual(snapshot.print);
    expect(imported?.recovery).toEqual(
      expect.arrayContaining(snapshot.recovery),
    );
    expect(imported?.assets).toEqual(snapshot.assets);
  } finally {
    await target.close();
  }
});
test("full backup preview, cancel, open existing and independent picture copy", async ({
  page,
}) => {
  const file = await backup(page);
  const source = page.url();
  await page.goto("/");
  await choose(page, file);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Picture files: 1");
  await dialog.getByText("Cancel").click();
  await expect(cards(page)).toHaveCount(1);
  await choose(page, file);
  await page.getByText("Open existing novel").click();
  await expect(page).toHaveURL(source);
  await page.goto("/");
  await choose(page, file);
  await page.getByText("Import as a separate copy").click();
  await expect(cards(page)).toHaveCount(2);
  await page.getByRole("link", { name: /imported copy/ }).click();
  await expectPicturesLoaded(page, 1);
  await expect(prose(page)).toContainText("First paragraph.");
  await prose(page).press("Home");
  await page.keyboard.type("Independent");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.goto(source);
  await expectPicturesLoaded(page, 1);
  await expect(prose(page)).not.toContainText("Independent");
});

test("damaged archive, hash mismatch, aborted activation and conflicting bytes cannot add a card", async ({
  page,
}) => {
  const file = await backup(page);
  await page.goto("/");
  const entries = unzipSync(file.buffer);
  const book = entries["book.json"];
  if (!book) throw new Error("Missing book");
  book[0] = 32;
  for (const buffer of [Buffer.from("broken"), Buffer.from(zipSync(entries))]) {
    await choose(page, { ...file, buffer });
    await expect(page.getByRole("dialog")).toContainText("Could not preview");
    await page.keyboard.press("Escape");
  }
  await page.evaluate(async () => {
    const path = "/src/platform/browser/writing-database.ts";
    const {
      WritingDatabase,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(path);
    const modulePath = "/src/platform/browser/novel-import.ts";
    const {
      BrowserNovelImport,
    }: typeof import("../../src/platform/browser/novel-import") = await import(
      modulePath
    );
    const repoPath = "/src/platform/browser/backup-repository.ts";
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(repoPath);
    const db = new WritingDatabase("the-novel-way-writing");
    const repo = new BrowserBackupRepository();
    try {
      const snapshot = await repo.snapshot();
      if (!snapshot) throw new Error("Missing snapshot");
      const contents = async () =>
        JSON.stringify(
          await Promise.all(db.tables.map((t) => t.toArray())),
          (_key, value: unknown) =>
            value instanceof ArrayBuffer
              ? Array.from(new Uint8Array(value))
              : value,
        );
      const before = await contents();
      const importer = new BrowserNovelImport(undefined, () => {
        throw new DOMException("Interrupted", "QuotaExceededError");
      });
      await importer.add(snapshot, true).then(
        () => {
          throw new Error("Unexpected commit");
        },
        (error: unknown) => {
          if (!(error instanceof Error) || error.name !== "QuotaExceededError")
            throw error;
        },
      );
      if ((await contents()) !== before) throw new Error("Partial import");
      const [asset] = await db.assets.toArray();
      if (!asset) throw new Error("Missing picture");
      new Uint8Array(asset.original).fill(0);
      await db.assets.put(asset);
    } finally {
      repo.close();
      db.close();
    }
  });
  const beforeCollision = await assetBytes(page);
  await choose(page, file);
  await page.getByText("Import as a separate copy").click();
  await expect(page.getByRole("dialog")).toContainText("Could not add");
  expect(await assetBytes(page)).toEqual(beforeCollision);
  await page.reload();
  await expect(cards(page)).toHaveCount(1);
});
