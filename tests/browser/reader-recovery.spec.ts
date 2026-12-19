import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";
import { bookWith, longChapter, seedBook } from "./reader-fixtures";

const reading = {
  preferences: {
    font: "mono" as const,
    size: 22,
    lineHeight: 1.8,
    measure: 30,
    paragraphSpacing: 0.5,
  },
  position: {
    chapterId: "c1",
    chapterIndex: 0,
    blockId: "c1-p3",
    blockIndex: 2,
    offset: 7,
  },
};

test("full backups and book transfers carry the reader's settings and place", async ({
  page,
}) => {
  const saved = bookWith([longChapter("c1", "Arrival", 5)]);
  await seedBook(page, saved, [], reading);
  const result = await page.evaluate(async (bookId) => {
    const backupPath = "/src/platform/browser/backup-repository.ts";
    const readingPath = "/src/platform/browser/reading-store.ts";
    const recoveryPath = "/src/features/recovery/index.ts";
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(backupPath);
    const {
      BrowserReadingStore,
    }: typeof import("../../src/platform/browser/reading-store") = await import(
      readingPath
    );
    const recovery: typeof import("../../src/features/recovery") = await import(
      recoveryPath
    );
    const source = new BrowserBackupRepository();
    const snapshot = await source.snapshot();
    source.close();
    if (!snapshot) throw new Error("No book was seeded.");
    const restoredName = `reader-backup-${crypto.randomUUID()}`;
    const restored = new BrowserBackupRepository(restoredName);
    const decoded = await recovery.decodeBackup(
      await recovery.encodeBackup(snapshot),
    );
    await restored.activate(await restored.stage(decoded, { expected: null }));
    restored.close();
    const transferredName = `reader-transfer-${crypto.randomUUID()}`;
    const transferred = new BrowserBackupRepository(transferredName);
    const transfer = recovery.decodeTransfer(
      recovery.encodeTransfer(
        recovery.createTransfer(snapshot, "2026-12-10T08:00:00.000Z"),
      ),
    );
    await recovery.importTransfer(transferred, transfer, null);
    transferred.close();
    const stores = [restoredName, transferredName].map(
      (name) => new BrowserReadingStore(name),
    );
    const states = await Promise.all(stores.map((store) => store.load(bookId)));
    for (const store of stores) store.close();
    for (const name of [restoredName, transferredName])
      await new Promise((resolve) => {
        indexedDB.deleteDatabase(name).onsuccess = resolve;
      });
    return { snapshot: snapshot.reading, states };
  }, saved.book.id);
  expect(result.snapshot).toEqual(reading);
  expect(result.states).toEqual([reading, reading]);

  // The restored place and settings are what the reader opens with.
  await page.setViewportSize({ width: 390, height: 600 });
  await openBook(page, "reader");
  const remembered = page.locator('.reader-text [data-block-id="c1-p3"]');
  await expect(remembered).toHaveCSS("font-size", "22px");
  await expect
    .poll(() =>
      remembered.evaluate((element) => {
        const bar = document.querySelector(".reader-bar");
        return (
          element.getBoundingClientRect().top -
          (bar?.getBoundingClientRect().bottom ?? 0)
        );
      }),
    )
    .toBeLessThanOrEqual(1);
});
