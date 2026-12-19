import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("checkpoints and backup history stay with one local copy", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const fixturePath = "/tests/browser/entry-fixtures.ts";
    const pointsPath = "/src/platform/browser/restore-point-store.ts";
    const backupPath = "/src/platform/browser/backup-repository.ts";
    const { entryFixture }: typeof import("./entry-fixtures") = await import(
      fixturePath
    );
    const {
      BrowserRestorePoints,
    }: typeof import("../../src/platform/browser/restore-point-store") =
      await import(pointsPath);
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(backupPath);
    const { db, name, entries, writers, ports } = await entryFixture();
    const points = entries.map(
      (entry) => new BrowserRestorePoints(name, { entryId: entry.id }),
    );
    const backups = entries.map(
      (entry) => new BrowserBackupRepository(name, { entryId: entry.id }),
    );
    const checkpoints = [];
    for (const store of points)
      checkpoints.push(await store.checkpoint(ports.now()));
    const histories = await Promise.all(
      points.map(async (store) =>
        (await store.history()).map((point) => point.saved.book.title),
      ),
    );
    const snapshots = await Promise.all(
      backups.map(async (backup) => {
        const snapshot = await backup.snapshot();
        return {
          title: snapshot?.active.book.title,
          history: snapshot?.recovery.map((point) => point.saved.book.title),
        };
      }),
    );
    points.forEach((store) => store.close());
    backups.forEach((backup) => backup.close());
    writers.forEach((writer) => writer.close());
    await db.delete();
    return { checkpoints, histories, snapshots };
  });
  expect(result).toEqual({
    checkpoints: ["created", "created"],
    histories: [["First"], ["Second"]],
    snapshots: [
      { title: "First", history: ["First"] },
      { title: "Second", history: ["Second"] },
    ],
  });
});

test("restoring shared recovery IDs creates independent removable histories", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const fixturePath = "/tests/browser/entry-fixtures.ts",
      pointsPath = "/src/platform/browser/restore-point-store.ts",
      backupPath = "/src/platform/browser/backup-repository.ts";
    const { entryFixture }: typeof import("./entry-fixtures") = await import(
      fixturePath
    );
    const {
      BrowserRestorePoints,
    }: typeof import("../../src/platform/browser/restore-point-store") =
      await import(pointsPath);
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(backupPath);
    const { db, name, entries, writers, ports } = await entryFixture();
    const [first, second] = entries;
    if (!first || !second) throw new Error("Missing entries");
    const a = new BrowserBackupRepository(name, { entryId: first.id }),
      b = new BrowserBackupRepository(name, { entryId: second.id });
    const pa = new BrowserRestorePoints(name, { entryId: first.id }),
      pb = new BrowserRestorePoints(name, { entryId: second.id });
    await pa.checkpoint(ports.now());
    const snapshot = await a.snapshot();
    if (!snapshot) throw new Error("Missing snapshot");
    await b.activate(await b.stage(snapshot));
    const originalId = snapshot.recovery[0]?.id;
    if (!originalId) throw new Error("Missing restore point");
    const copied = (await pb.history()).some(
      (point) => point.id === originalId,
    );
    await pb.remove(originalId);
    const ownStillPresent = (await pa.history()).some(
      (point) => point.id === originalId,
    );
    const otherRemoved = !(await pb.history()).some(
      (point) => point.id === originalId,
    );
    a.close();
    b.close();
    pa.close();
    pb.close();
    writers.forEach((writer) => writer.close());
    await db.delete();
    return { copied, ownStillPresent, otherRemoved };
  });
  expect(result).toEqual({
    copied: true,
    ownStillPresent: true,
    otherRemoved: true,
  });
});

test("restoration cannot activate another entry's stage or revoke its writer", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const fixturePath = "/tests/browser/entry-fixtures.ts",
      backupPath = "/src/platform/browser/backup-repository.ts",
      bookPath = "/src/features/book/index.ts";
    const { entryFixture }: typeof import("./entry-fixtures") = await import(
      fixturePath
    );
    const {
      BrowserBackupRepository,
    }: typeof import("../../src/platform/browser/backup-repository") =
      await import(backupPath);
    const {
      WritingSession,
      savedWritingBookSchema,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const { db, name, entries, writers, ports } = await entryFixture();
    const [first, second] = writers,
      [firstEntry, secondEntry] = entries;
    if (!first || !second || !firstEntry || !secondEntry)
      throw new Error("Missing entries");
    const backup = new BrowserBackupRepository(name, {
      entryId: firstEntry.id,
    });
    const otherBackup = new BrowserBackupRepository(name, {
      entryId: secondEntry.id,
    });
    const original = savedWritingBookSchema.parse(await first.load());
    const staleSession = new WritingSession(original, first, ports);
    const incoming = structuredClone(original);
    incoming.book.title = "Restored first";
    const id = await backup.stage({ active: incoming, recovery: [] });
    const foreignRejected = await otherBackup.activate(id).then(
      () => false,
      () => true,
    );
    const foreignCandidates = await otherBackup.candidates();
    await backup.activate(id);
    staleSession.edit("Keep this unsaved draft");
    await staleSession.flush();
    const other = await second.inspect();
    const output = {
      foreignRejected,
      foreignCandidates: foreignCandidates.length,
      first: (await backup.snapshot())?.active.book.title,
      second: savedWritingBookSchema.parse(other.raw).book.title,
      secondOwns: other.control.owner === second.ownerId,
      staleStatus: staleSession.status,
      draft: staleSession.state.book.chapter?.document.blocks[0],
    };
    backup.close();
    otherBackup.close();
    writers.forEach((writer) => writer.close());
    await db.delete();
    return output;
  });
  expect(result).toMatchObject({
    foreignRejected: true,
    foreignCandidates: 0,
    first: "Restored first",
    second: "Second",
    secondOwns: true,
    staleStatus: "failed",
    draft: { runs: [{ text: "Keep this unsaved draft" }] },
  });
});
