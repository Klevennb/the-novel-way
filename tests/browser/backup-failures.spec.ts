import { test, expect } from "./fixtures";

test("concurrent restore previews cannot poison recovery history with conflicting identities", async ({
  page,
}) => {
  await page.goto("/writing.html");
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
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(bookPath);
    const name = `concurrent-restores-${crypto.randomUUID()}`;
    const writer = new BrowserWritingRepository(name);
    const first = new BrowserBackupRepository(name);
    const second = new BrowserBackupRepository(name);
    const saved = await writer.create(
      createWritingBook("UTC", {
        id: () => crypto.randomUUID(),
        now: () => "2026-12-04T12:00:00.000Z",
      }),
    );
    const record = {
      id: crypto.randomUUID(),
      createdAt: "2026-12-04T12:00:00.000Z",
      saved,
    };
    const altered = structuredClone(record);
    altered.saved.book.title = "Conflicting recovery payload";
    const results = await Promise.allSettled([
      first.stage({ active: saved, recovery: [record] }),
      second.stage({ active: saved, recovery: [altered] }),
    ]);
    let portable = false;
    try {
      portable = (await first.snapshot()) !== null;
    } catch {
      /* Observe corrupted-history rejection. */
    }
    const unchanged =
      JSON.stringify(await writer.load()) === JSON.stringify(saved);
    first.close();
    second.close();
    await writer.destroy();
    return {
      accepted: results.filter((item) => item.status === "fulfilled").length,
      portable,
      unchanged,
    };
  });
  expect(result).toEqual({ accepted: 1, portable: true, unchanged: true });
});

test("interrupted restore stages and quota failures preserve both the current book and recoverable candidates", async ({
  page,
}) => {
  await page.goto("/writing.html");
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
    const name = `restore-failure-${crypto.randomUUID()}`;
    const writer = new BrowserWritingRepository(name);
    const backup = new BrowserBackupRepository(name);
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    const saved = await writer.create(createWritingBook("UTC", ports));
    const incoming = {
      active: { revision: 0, book: createWritingBook("UTC", ports) },
      recovery: [],
    };
    incoming.active.book.title = "Incoming";
    const failures: string[] = [];
    for (const point of [
      "after-safety",
      "after-stage",
      "before-switch",
      "after-switch",
    ] as const) {
      const failing = new BrowserBackupRepository(name, {
        fault: (current) => {
          if (current === point)
            throw new DOMException(
              "Injected interrupted write",
              "QuotaExceededError",
            );
        },
      });
      try {
        const id = await failing.stage(incoming);
        await failing.activate(id);
      } catch {
        failures.push(point);
      }
      if (JSON.stringify(await writer.load()) !== JSON.stringify(saved))
        throw new Error("Original book changed");
      failing.close();
    }
    const staged = await backup.candidates();
    const exported = await backup.snapshot();
    const preservedIncoming = staged.every((candidate) =>
      exported?.recovery.some(
        (record) =>
          record.id === candidate.id && record.saved.book.title === "Incoming",
      ),
    );
    const stale = await backup.stage(incoming);
    const session = new WritingSession(saved, writer, ports);
    session.edit("An intervening edit");
    await session.flush();
    const rejected = await backup.activate(stale).then(
      () => false,
      () => true,
    );
    const fresh = await backup.stage(incoming);
    await backup.activate(fresh);
    const final = await backup.snapshot();
    const latestPreserved = final?.recovery.some(
      (record) => record.saved.book.activity.length === 1,
    );
    backup.close();
    await writer.destroy();
    return {
      failures,
      stages: staged.length,
      preservedIncoming,
      rejected,
      latestPreserved,
    };
  });
  expect(result).toEqual({
    failures: ["after-safety", "after-stage", "before-switch", "after-switch"],
    stages: 2,
    preservedIncoming: true,
    rejected: true,
    latestPreserved: true,
  });
});
