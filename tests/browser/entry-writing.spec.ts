import { test, expect } from "./fixtures";

for (const corruption of ["head", "storageKey"] as const) {
  test(`a corrupt ${corruption} cannot redirect a writer into another entry`, async ({
    page,
  }) => {
    await page.goto("/writing.html");
    const result = await page.evaluate(async (corruption) => {
      const fixturePath = "/tests/browser/entry-fixtures.ts",
        writingPath = "/src/platform/browser/writing-repository.ts";
      const { entryFixture }: typeof import("./entry-fixtures") = await import(
        fixturePath
      );
      const {
        BrowserWritingRepository,
      }: typeof import("../../src/platform/browser/writing-repository") =
        await import(writingPath);
      const { db, name, writers, entries } = await entryFixture();
      const [firstEntry, secondEntry] = entries,
        first = writers[0];
      if (!firstEntry || !secondEntry || !first)
        throw new Error("Missing entries");
      const before = await first.inspect();
      if (corruption === "head")
        await db.heads.put({
          id: secondEntry.storageKey,
          datasetId: firstEntry.id,
        });
      else
        await db.library.put({
          id: secondEntry.id,
          payload: { ...secondEntry, storageKey: firstEntry.storageKey },
        });
      const attacker = new BrowserWritingRepository(
        name,
        undefined,
        secondEntry.id,
      );
      const rejected = await attacker.inspect().then(
        () => false,
        () => true,
      );
      if (corruption === "storageKey")
        await db.library.put({ id: secondEntry.id, payload: secondEntry });
      const unchanged =
        JSON.stringify(await first.inspect()) === JSON.stringify(before);
      attacker.close();
      writers.forEach((writer) => writer.close());
      await db.delete();
      return { rejected, unchanged };
    }, corruption);
    expect(result).toEqual({ rejected: true, unchanged: true });
  });
}

test("independent copies save and claim control without retargeting another entry", async ({
  page,
}) => {
  await page.goto("/writing.html");
  const result = await page.evaluate(async () => {
    const fixturePath = "/tests/browser/entry-fixtures.ts";
    const bookPath = "/src/features/book/index.ts";
    const { entryFixture }: typeof import("./entry-fixtures") = await import(
      fixturePath
    );
    const {
      savedWritingBookSchema,
      WritingSession,
      chapterText,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const { db, writers, ports } = await entryFixture().catch(
      (error: unknown) => {
        throw new Error(String(error));
      },
    );
    const [first, second] = writers;
    if (!first || !second) throw new Error("Missing fixture writers");
    const before = savedWritingBookSchema.parse(
      await first.load().catch((error: unknown) => {
        throw new Error(`Load first: ${String(error)}`);
      }),
    );
    const firstSession = new WritingSession(before, first, ports);
    firstSession.edit("Changed first copy");
    await firstSession.flush();
    const other = savedWritingBookSchema.parse(
      await second.load().catch((error: unknown) => {
        throw new Error(`Load second: ${String(error)}`);
      }),
    );
    const secondSession = new WritingSession(other, second, ports);
    secondSession.edit("Changed second copy");
    await secondSession.flush();
    const after = await Promise.all(
      writers.map(async (writer) => {
        const observed = await writer.inspect().catch((error: unknown) => {
          throw new Error(`Final inspection: ${String(error)}`);
        });
        const saved = savedWritingBookSchema.parse(observed.raw);
        return {
          title: saved.book.title,
          text: chapterText(saved.book),
          revision: saved.revision,
          owner: observed.control.owner === writer.ownerId,
        };
      }),
    );
    writers.forEach((writer) => writer.close());
    await db.delete();
    return after;
  });
  expect(result).toEqual([
    { title: "First", text: "Changed first copy", revision: 1, owner: true },
    { title: "Second", text: "Changed second copy", revision: 1, owner: true },
  ]);
});

test("backup request reminders do not cross copies with the same portable book identity", async ({
  page,
}) => {
  await page.goto("/writing.html");
  const result = await page.evaluate(async () => {
    const path = "/src/platform/browser/backup-request-log.ts";
    const {
      createBrowserBackupRequestLog,
    }: typeof import("../../src/platform/browser/backup-request-log") =
      await import(path);
    const request = {
      bookId: "shared-portable-book",
      revision: 1,
      requestedAt: "2026-12-12T12:00:00.000Z",
    };
    localStorage.setItem(
      "the-novel-way-backup-request-v1",
      JSON.stringify(request),
    );
    const first = createBrowserBackupRequestLog({
      entryId: "first",
      usesLegacySlot: true,
    });
    const second = createBrowserBackupRequestLog({
      entryId: "second",
      usesLegacySlot: false,
    });
    const legacy = first.read(),
      unrelated = second.read();
    first.record({ ...request, revision: 2 });
    second.record({ ...request, revision: 3 });
    return {
      legacy: legacy?.revision,
      unrelated,
      revisions: [first.read()?.revision, second.read()?.revision],
    };
  });
  expect(result).toEqual({ legacy: 1, unrelated: null, revisions: [2, 3] });
});

test("a failed save rolls back its catalog summary and keeps the draft for retry", async ({
  page,
}) => {
  await page.goto("/writing.html");
  const result = await page.evaluate(async () => {
    const fixturePath = "/tests/browser/entry-fixtures.ts",
      bookPath = "/src/features/book/index.ts",
      writerPath = "/src/platform/browser/writing-repository.ts",
      libraryPath = "/src/platform/browser/book-library.ts";
    const { entryFixture }: typeof import("./entry-fixtures") = await import(
      fixturePath
    );
    const {
      WritingSession,
      savedWritingBookSchema,
      chapterText,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(writerPath);
    const {
      BrowserBookLibrary,
    }: typeof import("../../src/platform/browser/book-library") = await import(
      libraryPath
    );
    const { db, name, entries, writers, ports } = await entryFixture();
    const entry = entries[0];
    if (!entry) throw new Error("Missing entry");
    let fail = true;
    const writer = new BrowserWritingRepository(
      name,
      () => {
        if (fail) throw new DOMException("Full", "QuotaExceededError");
      },
      entry.id,
    );
    const observed = await writer.inspect(),
      saved = savedWritingBookSchema.parse(observed.raw);
    await writer.claim({ revision: saved.revision, control: observed.control });
    const session = new WritingSession(saved, writer, ports),
      library = new BrowserBookLibrary(name);
    session.edit("Keep these four words");
    await session.flush();
    const failed = {
      status: session.status,
      draft: chapterText(session.state.book),
      saved: chapterText(
        savedWritingBookSchema.parse(await writer.load()).book,
      ),
      summary: await library.summary(entry.id),
    };
    fail = false;
    await session.flush();
    const summary = await library.summary(entry.id);
    const afterSave = summary?.editedAt;
    await writer.release();
    const seen = await writer.inspect();
    await writer.claim({ revision: 1, control: seen.control });
    const unchangedDate =
      (await library.summary(entry.id))?.editedAt === afterSave;
    library.close();
    writer.close();
    writers.forEach((writer) => writer.close());
    await db.delete();
    return { failed, summary, unchangedDate, status: session.status };
  });
  expect(result.failed).toEqual({
    status: "failed",
    draft: "Keep these four words",
    saved: "",
    summary: null,
  });
  expect(result).toMatchObject({
    status: "saved",
    unchangedDate: true,
    summary: { title: "First", words: 4, revision: 1, target: null },
  });
});

test("creation binds only after commit and an empty selection cannot open the default book", async ({
  page,
}) => {
  await page.goto("/writing.html");
  const result = await page.evaluate(async () => {
    const writingPath = "/src/platform/browser/writing-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(writingPath);
    const { createWritingBook }: typeof import("../../src/features/book") =
      await import(bookPath);
    const name = crypto.randomUUID();
    const book = createWritingBook("UTC", {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-12T12:00:00.000Z",
    });
    let abort = true;
    const writer = new BrowserWritingRepository(name, () => {
      if (abort) throw new DOMException("Storage full", "QuotaExceededError");
    });
    const failed = await writer.create(book).then(
      () => false,
      () => true,
    );
    const afterAbort = writer.context.entryId;
    abort = false;
    const channel = new BroadcastChannel(name + "-changes");
    const message = new Promise<unknown>((resolve) => {
      channel.onmessage = (event: MessageEvent<unknown>) => resolve(event.data);
    });
    await writer.create(book);
    const entryId = writer.context.entryId;
    const notification = await message;
    channel.close();
    const invalid = new BrowserWritingRepository(name, undefined, "");
    const rejected = await invalid.load().then(
      () => false,
      () => true,
    );
    invalid.close();
    await writer.destroy();
    return { failed, afterAbort, entryId, notification, rejected };
  });
  expect(result.failed).toBe(true);
  expect(result.afterAbort).toBeUndefined();
  expect(result.entryId).toBeTruthy();
  expect(result.notification).toEqual({ entryId: result.entryId });
  expect(result.rejected).toBe(true);
});
