import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("real saves retain edit dates across midnight, rollback, retry and timezone rejection", async ({
  page,
}) => {
  await openBook(page, "progress");
  const result = await page.evaluate(async () => {
    const repositoryPath = "/src/platform/browser/writing-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const progressPath = "/src/features/progress/index.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repositoryPath);
    const {
      createWritingBook,
      WritingSession,
      openWritingBook,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const { progressSummary }: typeof import("../../src/features/progress") =
      await import(progressPath);
    const name = `progress-save-${crypto.randomUUID()}`;
    let now = "2026-12-11T05:59:59.000Z";
    const ports = { id: () => crypto.randomUUID(), now: () => now };
    let fail = false;
    const repository = new BrowserWritingRepository(name, () => {
      if (fail) throw new DOMException("Test rollback", "QuotaExceededError");
    });
    try {
      const initial = await repository.create(
        createWritingBook("America/Chicago", ports),
      );
      const session = new WritingSession(initial, repository, ports);
      session.edit("word ".repeat(800));
      now = "2026-12-11T06:00:01.000Z";
      session.edit("word ".repeat(500));
      fail = true;
      await session.flush();
      const failed = session.state.status;
      const rollback = openWritingBook(await repository.load());
      if (rollback.kind !== "editable") throw new Error("Rollback lost book");
      const savedBeforeRetry = progressSummary(
        rollback.saved.book,
        now,
      ).totalWords;
      fail = false;
      await session.flush();
      const opened = openWritingBook(await repository.load());
      if (opened.kind !== "editable") throw new Error("Missing committed book");
      const committed = opened.saved;
      const repeated = await repository.save(0, committed.book);
      let timezoneRejected = false;
      try {
        await repository.save(committed.revision, {
          ...committed.book,
          reportingTimeZone: "America/Winnipeg",
        });
      } catch {
        timezoneRejected = true;
      }
      const reloaded = openWritingBook(await repository.load());
      if (reloaded.kind !== "editable")
        throw new Error("Timezone rejection lost book");
      const firstId = initial.book.chapter?.id;
      if (!firstId) throw new Error("Missing chapter");
      const readSummary = async () => {
        const opened = openWritingBook(await repository.load());
        if (opened.kind !== "editable") throw new Error("Missing saved book");
        return progressSummary(opened.saved.book, now);
      };
      session.changeChapters({ kind: "remove", id: firstId });
      await session.flush();
      const removed = await readSummary();
      session.changeChapters({ kind: "restore", id: firstId });
      await session.flush();
      const restored = await readSummary();
      session.changeChapters({ kind: "create", title: "Second" });
      await session.flush();
      const second = session.state.book.remainingChapters[0];
      if (!second) throw new Error("Missing second chapter");
      session.edit("");
      session.selectChapter(second.id);
      session.edit("word ".repeat(500));
      await session.flush();
      const moved = await readSummary();
      session.editDocument({
        version: 1,
        blocks: [
          {
            id: "prose",
            kind: "paragraph",
            runs: [{ text: "word ".repeat(500), marks: [] }],
          },
          {
            id: "picture",
            kind: "picture",
            caption: "Two caption words",
            alt: "Excluded alt text",
            decorative: false,
            width: "full",
            omitted: {
              name: "excluded file name.png",
              mediaType: "image/png",
              size: 4,
              width: 1,
              height: 1,
              sha256: "a".repeat(64),
            },
          },
        ],
      });
      await session.flush();
      const captioned = await readSummary();
      return {
        failed,
        savedBeforeRetry,
        status: session.state.status,
        count: committed.book.activity.length,
        repeatedRevision: repeated.revision,
        revision: committed.revision,
        timezoneRejected,
        removed,
        restored,
        moved,
        captioned,
        summary: progressSummary(reloaded.saved.book, now),
      };
    } finally {
      repository.close();
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    }
  });
  expect(result).toMatchObject({
    failed: "failed",
    savedBeforeRetry: 0,
    status: "saved",
    count: 2,
    timezoneRejected: true,
  });
  expect(result.repeatedRevision).toBe(result.revision);
  expect(result.summary).toMatchObject({
    totalWords: 500,
    todayGrowth: -300,
    today: "2026-12-11",
    daily: [
      { date: "2026-12-10", writing: 800, adjustments: 0, net: 800 },
      { date: "2026-12-11", writing: -300, adjustments: 0, net: -300 },
    ],
  });
  expect(result.removed).toMatchObject({ totalWords: 0, todayGrowth: -800 });
  expect(result.restored).toMatchObject({ totalWords: 500, todayGrowth: -300 });
  expect(result.moved).toMatchObject({ totalWords: 500, todayGrowth: -300 });
  expect(result.moved.chapters.map((chapter) => chapter.words)).toEqual([
    0, 500,
  ]);
  expect(result.captioned).toMatchObject({
    totalWords: 503,
    todayGrowth: -297,
  });
  expect(result.summary.history.reduce((sum, row) => sum + row.net, 0)).toBe(
    500,
  );
});

for (const [name, instants, date] of [
  [
    "spring DST jump",
    ["2026-03-08T07:59:59.000Z", "2026-03-08T08:00:01.000Z"],
    "2026-03-08",
  ],
  [
    "autumn repeated hour",
    ["2026-11-01T06:30:00.000Z", "2026-11-01T07:30:00.000Z"],
    "2026-11-01",
  ],
] as const) {
  test(`real saves across ${name} use the fixed reporting date`, async ({
    page,
  }) => {
    await openBook(page, "progress");
    const result = await page.evaluate(async (instants) => {
      const repositoryPath = "/src/platform/browser/writing-repository.ts";
      const bookPath = "/src/features/book/index.ts";
      const progressPath = "/src/features/progress/index.ts";
      const {
        BrowserWritingRepository,
      }: typeof import("../../src/platform/browser/writing-repository") =
        await import(repositoryPath);
      const {
        createWritingBook,
        WritingSession,
        openWritingBook,
      }: typeof import("../../src/features/book") = await import(bookPath);
      const { progressSummary }: typeof import("../../src/features/progress") =
        await import(progressPath);
      const database = `progress-dst-${crypto.randomUUID()}`;
      const repository = new BrowserWritingRepository(database);
      let now: string = instants[0];
      const ports = { now: () => now, id: () => crypto.randomUUID() };
      try {
        const initial = await repository.create(
          createWritingBook("America/Chicago", ports),
        );
        const session = new WritingSession(initial, repository, ports);
        session.edit("One two three");
        now = instants[1];
        session.edit("One");
        await session.flush();
        const saved = openWritingBook(await repository.load());
        if (saved.kind !== "editable") throw new Error("Missing saved book");
        return progressSummary(saved.saved.book, now);
      } finally {
        repository.close();
        await new Promise<void>((resolve, reject) => {
          const request = indexedDB.deleteDatabase(database);
          request.onsuccess = () => resolve();
          request.onerror = () => reject(request.error);
        });
      }
    }, instants);
    expect(result.daily).toEqual([
      { date, writing: 1, adjustments: 0, net: 1 },
    ]);
    expect(result.totalWords).toBe(1);
  });
}
