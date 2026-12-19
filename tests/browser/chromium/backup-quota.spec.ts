import { openBook } from "../book-navigation";
import { test, expect } from "../fixtures";

test("native origin quota rejects staging without losing the original or incoming book", async ({
  page,
  context,
}) => {
  await openBook(page);
  const client = await context.newCDPSession(page);
  await client.send("Storage.overrideQuotaForOrigin", {
    origin: "http://127.0.0.1:4173",
    quotaSize: 1024 * 1024,
  });
  try {
    const result = await page.evaluate(async () => {
      const writingPath = "/src/platform/browser/writing-repository.ts";
      const backupPath = "/src/platform/browser/backup-repository.ts";
      const bookPath = "/src/features/book/index.ts";
      const {
        BrowserWritingRepository,
      }: typeof import("../../../src/platform/browser/writing-repository") =
        await import(writingPath);
      const {
        BrowserBackupRepository,
      }: typeof import("../../../src/platform/browser/backup-repository") =
        await import(backupPath);
      const { createWritingBook }: typeof import("../../../src/features/book") =
        await import(bookPath);
      const name = `backup-native-quota-${crypto.randomUUID()}`;
      const writer = new BrowserWritingRepository(name);
      const backup = new BrowserBackupRepository(name);
      const ports = {
        id: () => crypto.randomUUID(),
        now: () => "2026-12-04T12:00:00.000Z",
      };
      const original = await writer.create(createWritingBook("UTC", ports));
      const incoming = {
        active: { revision: 0, book: createWritingBook("UTC", ports) },
        recovery: [],
      };
      // Metadata is valid authoring data, large enough to exceed the origin quota.
      incoming.active.book.title = "A".repeat(4 * 1024 * 1024);
      let error = "";
      try {
        await backup.stage(incoming);
      } catch (cause) {
        error = cause instanceof Error ? cause.name : "Unknown";
      }
      const unchanged =
        JSON.stringify(await writer.load()) === JSON.stringify(original);
      const preservedIncoming = incoming.active.book.title.length;
      const pinned = (await backup.snapshot())?.recovery.length;
      backup.close();
      await writer.destroy();
      return { error, unchanged, preservedIncoming, pinned };
    });
    expect(["QuotaExceededError", "AbortError"]).toContain(result.error);
    expect(result).toMatchObject({
      unchanged: true,
      preservedIncoming: 4 * 1024 * 1024,
      pinned: 1,
    });
  } finally {
    await client.send("Storage.overrideQuotaForOrigin", {
      origin: "http://127.0.0.1:4173",
    });
    await client.detach();
  }
});
