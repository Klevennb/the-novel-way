import { takeControlIfNeeded } from "./release-helpers";
import { test, expect } from "./fixtures";
import { readFile } from "node:fs/promises";
import {
  startBook,
  pngFile,
  storedBook,
  exportTransfer,
  assetBytes,
} from "./transfer-helpers";
import type { Page } from "@playwright/test";

const image = (page: Page) =>
  page.getByRole("img", { name: "Current book cover" });
const cards = (page: Page) => page.locator("#shelf strong img");
async function uploadCover(page: Page, name: string) {
  const previous = await page.locator("[data-cover] img").getAttribute("src");
  await expect(page.locator("#book-cover")).toBeEnabled();
  await page.locator("#book-cover").setInputFiles(pngFile(name));
  await expect(image(page)).toBeVisible();
  if (previous) await expect(image(page)).not.toHaveAttribute("src", previous);
  await expect(page.getByRole("status")).toHaveText("Saved");
}

test("cover edits refresh another tab, survive reload and leave the manuscript intact", async ({
  page,
  context,
}) => {
  await startBook(page);
  const original = await storedBook(page);
  const shelf = await context.newPage();
  await shelf.goto("/");
  await expect(shelf.locator("#shelf strong")).toHaveText("My book");
  await uploadCover(page, "first.png");
  await expect(cards(shelf)).toBeVisible();
  await page.reload();
  await takeControlIfNeeded(page);
  await expect(image(page)).toBeVisible();
  const previous = await image(page).getAttribute("src");
  await page
    .getByLabel(/Change cover/)
    .setInputFiles({ ...pngFile(), buffer: Buffer.from("invalid") });
  await expect(page.locator("[data-cover] [role=alert]")).not.toBeEmpty();
  await expect(image(page)).toHaveAttribute("src", previous ?? "missing");
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (
      ...args: Parameters<IDBObjectStore["add"]>
    ) {
      if (this.name === "assets") {
        IDBObjectStore.prototype.add = add;
        throw new DOMException("Full", "QuotaExceededError");
      }
      return add.apply(this, args);
    };
  });
  await page.getByLabel(/Change cover/).setInputFiles(pngFile("quota.png"));
  await expect(page.locator("[data-cover] [role=alert]")).toContainText(
    "Not enough browser storage",
  );
  await expect(image(page)).toHaveAttribute("src", previous ?? "missing");
  const old = await cards(shelf).getAttribute("src");
  await uploadCover(page, "replacement.png");
  await expect(cards(shelf)).not.toHaveAttribute("src", old ?? "missing");
  await page.getByRole("button", { name: "Remove cover" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await expect(cards(shelf)).toHaveCount(0);
  await expect(shelf.locator("#shelf strong")).toHaveText("My book");
  expect((await storedBook(page))?.book).toEqual(original?.book);
});

test("full backups share immutable covers safely and JSON never resolves the source file", async ({
  page,
}) => {
  await startBook(page);
  await uploadCover(page, "harbour.png");
  const source = page.url();
  const transfer = await exportTransfer(page);
  expect(JSON.parse(transfer.buffer.toString())).toMatchObject({
    active: { book: { cover: { omitted: { name: "harbour.png" } } } },
  });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download full backup" }).click();
  const backup = {
    name: "book.novelway",
    mimeType: "application/zip",
    buffer: await readFile(await (await download).path()),
  };
  const bytes = await assetBytes(page);
  await page.goto("/");
  for (const file of [backup, transfer]) {
    await page.getByRole("button", { name: "Import novel" }).click();
    await page.locator("#import-dialog input").setInputFiles(file);
    await expect(page.getByRole("dialog")).toContainText(
      file === backup
        ? "Custom cover included"
        : "Cover image omitted: harbour.png",
    );
    await page.getByText("Import as a separate copy").click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  await expect(cards(page)).toHaveCount(2);
  await page
    .getByRole("link", { name: /^My book \(imported copy 2\)/ })
    .click();
  await expect(page.locator("[data-cover]")).toContainText(
    "Cover file omitted: harbour.png",
  );
  await expect(image(page)).toBeHidden();
  await page.goto(source);
  await takeControlIfNeeded(page);
  await page.getByRole("button", { name: "Remove cover" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.goto("/");
  await expect(cards(page)).toHaveCount(1);
  await page.evaluate(async () => {
    const path = "/src/platform/browser/storage-maintenance.ts";
    const {
      BrowserStorageMaintenance,
    }: typeof import("../../src/platform/browser/storage-maintenance") =
      await import(path);
    const store = new BrowserStorageMaintenance();
    try {
      await store.reclaimPictures("2099-01-01T00:00:00.000Z");
    } finally {
      store.close();
    }
  });
  expect(await assetBytes(page)).toEqual(bytes);
  await page.reload();
  await expect(cards(page)).toBeVisible();
  await page.getByRole("link", { name: /^My book \(imported copy\) / }).click();
  await expect(image(page)).toBeVisible();
});

test("missing cover bytes fall back to the title without blocking the editor", async ({
  page,
}) => {
  await startBook(page);
  await uploadCover(page, "cover.png");
  await page.evaluate(async () => {
    const path = "/src/platform/browser/writing-database.ts";
    const {
      WritingDatabase,
      WRITING_DATABASE_NAME,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(path);
    const db = new WritingDatabase(WRITING_DATABASE_NAME);
    try {
      await db.assets.clear();
    } finally {
      db.close();
    }
  });
  await page.goto("/");
  const link = page.getByRole("link", { name: /My book/ });
  await expect(link).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await link.click();
  await takeControlIfNeeded(page);
  await expect(page.locator("[data-cover] [role=alert]")).toContainText(
    "Cover unavailable",
  );
  await expect(page.getByLabel("Chapter text", { exact: true })).toBeEditable();
});

test("an interrupted restore protects its cover and rejects conflicting bytes before activation", async ({
  page,
}) => {
  await startBook(page);
  await uploadCover(page, "staged.png");
  const result = await page.evaluate(async () => {
    const repoPath = "/src/platform/browser/backup-repository.ts";
    const cleanupPath = "/src/platform/browser/storage-maintenance.ts";
    const dbPath = "/src/platform/browser/writing-database.ts";
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(repoPath);
    const {
      BrowserStorageMaintenance,
    }: typeof import("../../src/platform/browser/storage-maintenance") =
      await import(cleanupPath);
    const {
      WritingDatabase,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(dbPath);
    const name = "cover-stage";
    const source = new BrowserBackupRepository();
    const target = new BrowserBackupRepository(name);
    const cleanup = new BrowserStorageMaintenance(name);
    const db = new WritingDatabase(name);
    try {
      const snapshot = await source.snapshot();
      const asset = snapshot?.assets?.[0];
      if (!snapshot || !asset) throw new Error("Missing cover");
      const stage = await target.stage(snapshot, { expected: null });
      const reclaimed = await cleanup.reclaimPictures(
        "2099-01-01T00:00:00.000Z",
      );
      const prior = await db.assets.get(asset.metadata.id);
      if (!prior) throw new Error("Premature cleanup");
      const damaged = prior.original.slice(0);
      new Uint8Array(damaged).fill(0);
      await db.assets.put({ ...prior, original: damaged });
      let refused = false;
      try {
        await target.stage(snapshot, { expected: null });
      } catch (error) {
        if (
          !(error instanceof Error) ||
          !error.message.includes("different picture")
        )
          throw error;
        refused = true;
      }
      const unchanged = (await db.readAsset(asset.metadata.id))?.original.every(
        (byte) => byte === 0,
      );
      await db.assets.put(prior);
      await target.activate(stage);
      const restored = await target.snapshot();
      return {
        reclaimed,
        refused,
        unchanged,
        cover: restored?.active.book.cover,
        expected: snapshot.active.book.cover,
      };
    } finally {
      db.close();
      cleanup.close();
      source.close();
      target.close();
    }
  });
  expect(result).toMatchObject({
    reclaimed: { count: 0 },
    refused: true,
    unchanged: true,
    cover: result.expected,
  });
});
