import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("a fresh installation can restore a package at the full recovery entry limit", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const backupPath = "/src/platform/browser/backup-repository.ts";
    const writingPath = "/src/platform/browser/writing-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(backupPath);
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(writingPath);
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(bookPath);
    const name = `full-history-${crypto.randomUUID()}`;
    const backup = new BrowserBackupRepository(name);
    const writer = new BrowserWritingRepository(name);
    const saved = {
      revision: 0,
      book: createWritingBook("UTC", {
        id: () => crypto.randomUUID(),
        now: () => "2026-12-04T12:00:00.000Z",
      }),
    };
    const snapshot = {
      active: saved,
      recovery: Array.from({ length: 254 }, () => ({
        id: crypto.randomUUID(),
        createdAt: "2026-12-04T12:00:00.000Z",
        saved,
      })),
    };
    let restored = false;
    try {
      await backup.activate(await backup.stage(snapshot));
      restored = (await backup.snapshot())?.recovery.length === 254;
    } catch {
      /* Observe admission through the public workflow. */
    }
    backup.close();
    await writer.destroy();
    return restored;
  });
  expect(result).toBe(true);
});

test("restore stages without replacement, retains the previous book and fences old writers", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const writingPath = "/src/platform/browser/writing-repository.ts";
    const backupPath = "/src/platform/browser/backup-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(writingPath);
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(backupPath);
    const {
      createWritingBook,
      WritingSession,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const name = `backup-${crypto.randomUUID()}`;
    const writer = new BrowserWritingRepository(name);
    const backup = new BrowserBackupRepository(name);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    const original = await writer.create(createWritingBook("UTC", ports));
    const session = new WritingSession(original, writer, ports);
    session.edit("Original chapter");
    await session.flush();
    const before = await writer.load();
    const incoming = {
      active: { revision: 0, book: createWritingBook("UTC", ports) },
      recovery: [],
    };
    incoming.active.book.title = "Restored book";
    const id = await backup.stage(incoming);
    const unchanged =
      JSON.stringify(await writer.load()) === JSON.stringify(before);
    backup.close();
    const reopened = new BrowserBackupRepository(name);
    const candidates = await reopened.candidates();
    await reopened.activate(id);
    const restored = await reopened.snapshot();
    session.edit("Stale writer");
    await session.flush();
    const fenced = session.state.status;
    const active = await writer.load();
    const legacyHistory = await reopened.legacyHistory();
    reopened.close();
    await writer.destroy();
    return {
      unchanged,
      candidates: candidates.length,
      title: restored?.active.book.title,
      retained: legacyHistory.some((item) =>
        item.saved.book.chapter?.document.blocks.some(
          (block) =>
            "runs" in block &&
            block.runs.some(
              (run) => "text" in run && run.text === "Original chapter",
            ),
        ),
      ),
      ownHistoryExcludesReplacedBook: !restored?.recovery.some(
        (item) => item.saved.book.id === original.book.id,
      ),
      fenced,
      active,
    };
  });
  expect(result).toMatchObject({
    unchanged: true,
    candidates: 1,
    title: "Restored book",
    retained: true,
    ownHistoryExcludesReplacedBook: true,
    fenced: "failed",
  });
});
