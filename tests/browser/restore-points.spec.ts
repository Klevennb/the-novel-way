import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

/**
 * Adapter checks against real IndexedDB. Each test imports modules from the
 * dev server and uses its own database name.
 */
test.beforeEach(async ({ page }) => {
  await openBook(page);
});

test("checkpoints only changed state, at most every five minutes, and expire by policy", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const paths = {
      writing: "/src/platform/browser/writing-repository.ts",
      points: "/src/platform/browser/restore-point-store.ts",
      book: "/src/features/book/index.ts",
    };
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(paths.writing);
    const {
      BrowserRestorePoints,
    }: typeof import("../../src/platform/browser/restore-point-store") =
      await import(paths.points);
    const {
      createWritingBook,
      WritingSession,
    }: typeof import("../../src/features/book") = await import(paths.book);
    const name = `points-${crypto.randomUUID()}`;
    const writer = new BrowserWritingRepository(name);
    const points = new BrowserRestorePoints(name);
    const start = Date.parse("2026-12-04T12:00:00.000Z");
    const at = (minutes: number) =>
      new Date(start + minutes * 60 * 1000).toISOString();
    const ports = { id: () => crypto.randomUUID(), now: () => at(0) };
    const saved = await writer.create(createWritingBook("UTC", ports));
    const session = new WritingSession(saved, writer, ports);
    const results: string[] = [];
    results.push(await points.checkpoint(at(0)));
    results.push(await points.checkpoint(at(1)));
    session.edit("A first line");
    await session.flush();
    results.push(await points.checkpoint(at(4)));
    results.push(await points.checkpoint(at(5)));
    // A quiet hour without edits adds nothing.
    results.push(await points.checkpoint(at(65)));
    for (let index = 0; index < 22; index++) {
      session.edit(`Line ${index}`);
      await session.flush();
      await points.checkpoint(at(70 + index * 5));
    }
    const history = await points.history();
    points.close();
    await writer.destroy();
    return {
      results,
      automatic: history.filter((item) => item.reason === "automatic").length,
    };
  });
  expect(result.results).toEqual([
    "created",
    "unchanged",
    "unchanged",
    "created",
    "unchanged",
  ]);
  expect(result.automatic).toBe(20);
});

test("an interrupted checkpoint leaves history and saved writing intact", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const paths = {
      writing: "/src/platform/browser/writing-repository.ts",
      points: "/src/platform/browser/restore-point-store.ts",
      book: "/src/features/book/index.ts",
    };
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(paths.writing);
    const {
      BrowserRestorePoints,
    }: typeof import("../../src/platform/browser/restore-point-store") =
      await import(paths.points);
    const {
      createWritingBook,
      WritingSession,
    }: typeof import("../../src/features/book") = await import(paths.book);
    const name = `interrupted-${crypto.randomUUID()}`;
    const writer = new BrowserWritingRepository(name);
    const failing = new BrowserRestorePoints(name, {
      fault: () => {
        throw new Error("Interrupted");
      },
    });
    const points = new BrowserRestorePoints(name);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    const saved = await writer.create(createWritingBook("UTC", ports));
    const session = new WritingSession(saved, writer, ports);
    session.edit("Kept words");
    await session.flush();
    let failed = false;
    try {
      await failing.checkpoint("2026-12-04T12:00:00.000Z");
    } catch {
      failed = true;
    }
    const afterFailure = (await points.history()).length;
    session.edit("Kept words and more");
    await session.flush();
    const status = session.state.status;
    const retried = await points.checkpoint("2026-12-04T12:00:00.000Z");
    failing.close();
    points.close();
    await writer.destroy();
    return { failed, afterFailure, status, retried };
  });
  expect(result).toEqual({
    failed: true,
    afterFailure: 0,
    status: "saved",
    retried: "created",
  });
});

test("safety points pin only the current saved book and are removed only on request", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const paths = {
      writing: "/src/platform/browser/writing-repository.ts",
      points: "/src/platform/browser/restore-point-store.ts",
      book: "/src/features/book/index.ts",
    };
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(paths.writing);
    const {
      BrowserRestorePoints,
    }: typeof import("../../src/platform/browser/restore-point-store") =
      await import(paths.points);
    const {
      createWritingBook,
      WritingSession,
    }: typeof import("../../src/features/book") = await import(paths.book);
    const name = `pinned-${crypto.randomUUID()}`;
    const writer = new BrowserWritingRepository(name);
    const points = new BrowserRestorePoints(name);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    const original = await writer.create(createWritingBook("UTC", ports));
    const session = new WritingSession(original, writer, ports);
    session.edit("Newer words");
    await session.flush();
    const messages: string[] = [];
    try {
      await points.pin(original, "pre-chapter-recovery", ports.now());
    } catch (error) {
      messages.push(error instanceof Error ? error.message : "");
    }
    const committed = session.committed;
    if (!committed) throw new Error("Expected a committed book");
    const id = await points.pin(committed, "pre-chapter-recovery", ports.now());
    // Pinned points survive any amount of time and checkpointing.
    for (let day = 1; day < 40; day++) {
      session.edit(`Day ${day}`);
      await session.flush();
      await points.checkpoint(
        new Date(Date.parse(ports.now()) + day * 86_400_000).toISOString(),
      );
    }
    const kept = (await points.history()).some((item) => item.id === id);
    await points.remove(id);
    const removed = !(await points.history()).some((item) => item.id === id);
    try {
      await points.remove(id);
    } catch (error) {
      messages.push(error instanceof Error ? error.message : "");
    }
    points.close();
    await writer.destroy();
    return { messages, kept, removed };
  });
  expect(result.kept).toBe(true);
  expect(result.removed).toBe(true);
  expect(result.messages[0]).toMatch(/changed before it could be preserved/);
  expect(result.messages[1]).toMatch(/no longer stored here/);
});

test("a full history skips checkpoints instead of removing pinned points", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const paths = {
      writing: "/src/platform/browser/writing-repository.ts",
      points: "/src/platform/browser/restore-point-store.ts",
      database: "/src/platform/browser/writing-database.ts",
      book: "/src/features/book/index.ts",
    };
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(paths.writing);
    const {
      BrowserRestorePoints,
    }: typeof import("../../src/platform/browser/restore-point-store") =
      await import(paths.points);
    const {
      WritingDatabase,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(paths.database);
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(paths.book);
    const name = `full-${crypto.randomUUID()}`;
    const writer = new BrowserWritingRepository(name);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    const saved = await writer.create(createWritingBook("UTC", ports));
    const db = new WritingDatabase(name);
    await db.recovery.bulkAdd(
      Array.from({ length: 254 }, () => {
        const id = crypto.randomUUID();
        return {
          id,
          payload: { id, createdAt: ports.now(), saved, reason: "pre-restore" },
        };
      }),
    );
    // Arrange the same associations produced by the public pin workflow.
    const recordsPath = "/src/platform/browser/library-records.ts";
    const {
      registerSlot,
    }: typeof import("../../src/platform/browser/library-records") =
      await import(recordsPath);
    await db.transaction("rw", db.tables, async () => {
      await registerSlot(db.libraryTables, {
        origin: "migrated",
        now: ports.now(),
        newId: ports.id,
      });
    });
    db.close();
    const points = new BrowserRestorePoints(name);
    const outcome = await points.checkpoint(ports.now());
    const count = (await points.history()).length;
    points.close();
    await writer.destroy();
    return { outcome, count };
  });
  expect(result).toEqual({ outcome: "full", count: 254 });
});

test("picture cleanup removes only unreachable files past their grace period", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const paths = {
      writing: "/src/platform/browser/writing-repository.ts",
      maintenance: "/src/platform/browser/storage-maintenance.ts",
      database: "/src/platform/browser/writing-database.ts",
      book: "/src/features/book/index.ts",
    };
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(paths.writing);
    const {
      BrowserStorageMaintenance,
    }: typeof import("../../src/platform/browser/storage-maintenance") =
      await import(paths.maintenance);
    const {
      WritingDatabase,
    }: typeof import("../../src/platform/browser/writing-database") =
      await import(paths.database);
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(paths.book);
    const name = `cleanup-${crypto.randomUUID()}`;
    const writer = new BrowserWritingRepository(name);
    const now = "2026-12-10T12:00:00.000Z";
    const ports = { id: () => crypto.randomUUID(), now: () => now };
    await writer.create(createWritingBook("UTC", ports));
    const db = new WritingDatabase(name);
    const asset = (addedAt: string) => {
      const id = crypto.randomUUID();
      const hash = "a".repeat(64);
      return {
        id,
        metadata: {
          id,
          name: "harbour.png",
          addedAt,
          mediaType: "image/png",
          size: 10,
          width: 4,
          height: 4,
          sha256: hash,
          display: {
            mediaType: "image/png",
            size: 5,
            width: 4,
            height: 4,
            sha256: hash,
          },
        },
        original: new ArrayBuffer(10),
        display: new ArrayBuffer(5),
      };
    };
    const old = "2026-11-01T00:00:00.000Z";
    const retained = asset(old);
    const orphan = asset(old);
    const fresh = asset(now);
    await db.assets.bulkAdd([retained, orphan, fresh]);
    // Only a retained restore point still uses this picture.
    const book = createWritingBook("UTC", ports);
    if (!book.chapter) throw new Error("Missing chapter");
    book.chapter.document.blocks = [
      {
        id: crypto.randomUUID(),
        kind: "picture",
        assetId: retained.id,
        caption: "",
        alt: "Harbour",
        decorative: false,
        width: "full",
      },
    ];
    const pointId = crypto.randomUUID();
    await db.recovery.add({
      id: pointId,
      payload: {
        id: pointId,
        createdAt: old,
        saved: { revision: 0, book },
        reason: "automatic",
      },
    });
    const maintenance = new BrowserStorageMaintenance(name, {
      estimate: async () => ({ usage: 90, quota: 100 }),
    });
    const estimate = await maintenance.estimate();
    const preview = await maintenance.unusedPictures(now);
    // An unreadable record stops cleanup entirely.
    const brokenId = crypto.randomUUID();
    await db.recovery.add({ id: brokenId, payload: { id: brokenId } });
    let refused = "";
    try {
      await maintenance.reclaimPictures(now);
    } catch (error) {
      refused = error instanceof Error ? error.message : "";
    }
    const afterRefusal = await db.assets.count();
    await db.recovery.delete(brokenId);
    const reclaimed = await maintenance.reclaimPictures(now);
    const remaining = (await db.assets.toCollection().primaryKeys()).sort();
    maintenance.close();
    db.close();
    await writer.destroy();
    return {
      estimate,
      preview,
      refused,
      afterRefusal,
      reclaimed,
      remaining,
      expected: [retained.id, fresh.id].sort(),
    };
  });
  expect(result.estimate).toEqual({ usage: 90, quota: 100 });
  expect(result.preview).toEqual({ count: 1, bytes: 15 });
  expect(result.refused).toMatch(/could not be read, so no picture files/);
  expect(result.afterRefusal).toBe(3);
  expect(result.reclaimed).toEqual({ count: 1, bytes: 15 });
  expect(result.remaining).toEqual(result.expected);
});
