import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("the writing boundary checks the same immutable snapshot that it persists", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const repositoryModule = "/src/platform/browser/writing-repository.ts";
    const bookModule = "/src/features/book/index.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repositoryModule);
    const {
      createWritingBook,
      WritingSession,
    }: typeof import("../../src/features/book") = await import(bookModule);
    const repository = new BrowserWritingRepository(
      `immutable-writing-${crypto.randomUUID()}`,
    );
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-03T12:00:00.000Z",
    };
    const saved = await repository.create(createWritingBook("UTC", ports));
    const session = new WritingSession(saved, repository, ports);
    session.edit("Different candidate");
    const mutable = { ...session.state.book, id: "wrong-book" };
    const pending = repository.save(0, mutable);
    mutable.id = saved.book.id;
    let rejected = false;
    try {
      await pending;
    } catch {
      rejected = true;
    }
    const after = await repository.load();
    await repository.destroy();
    return {
      rejected,
      unchanged: JSON.stringify(after) === JSON.stringify(saved),
    };
  });
  expect(result).toEqual({ rejected: true, unchanged: true });
});

test("writing transactions roll back, retry idempotently, and reject stale revisions", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const repositoryModule = "/src/platform/browser/writing-repository.ts";
    const bookModule = "/src/features/book/index.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repositoryModule);
    const {
      createWritingBook,
      WritingSession,
    }: typeof import("../../src/features/book") = await import(bookModule);
    const name = `writing-contract-${crypto.randomUUID()}`;
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-03T12:00:00.000Z",
    };
    const repository = new BrowserWritingRepository(name);
    const saved = await repository.create(createWritingBook("UTC", ports));
    const errors: string[] = [];
    try {
      await repository.create(saved.book);
    } catch {
      errors.push("duplicate-create");
    }
    const session = new WritingSession(saved, repository, ports);
    session.edit("Committed text");
    await session.flush();
    const committed = session.state.book;
    const retry = await repository.save(0, committed);
    const loser = new WritingSession(saved, repository, ports);
    loser.edit("Losing text");
    await loser.flush();
    const beforeFailure = await repository.load();
    const failing = new BrowserWritingRepository(name, () => {
      throw new DOMException("No space", "QuotaExceededError");
    });
    await failing.claim({
      revision: 1,
      control: (await failing.inspect()).control,
    });
    const failedSession = new WritingSession(
      { revision: 1, book: committed },
      failing,
      ports,
    );
    failedSession.edit("Uncommitted latest text");
    await failedSession.flush();
    const afterFailure = await repository.load();
    await repository.claim({
      revision: 1,
      control: (await repository.inspect()).control,
    });
    for (const book of [
      { ...committed, id: "other" },
      { ...committed, reportingTimeZone: "America/Chicago" },
      { ...committed, activity: [] },
    ]) {
      try {
        await repository.save(1, book);
      } catch {
        errors.push("invalid-save");
      }
    }
    failing.close();
    repository.close();
    const reopened = new BrowserWritingRepository(name);
    const preserved = await reopened.load();
    await reopened.destroy();
    const creationName = `${name}-creation`;
    const failedCreation = new BrowserWritingRepository(creationName, () => {
      throw new Error("Creation interrupted");
    });
    try {
      await failedCreation.create(createWritingBook("UTC", ports));
    } catch {
      errors.push("failed-create");
    }
    const absent = await failedCreation.load();
    await failedCreation.destroy();
    return {
      retry: retry.revision,
      loserStatus: loser.state.status,
      losingRecovery: loser.recoveryDownload(),
      failureStatus: failedSession.state.status,
      atomic: JSON.stringify(beforeFailure) === JSON.stringify(afterFailure),
      reopened: JSON.stringify(beforeFailure) === JSON.stringify(preserved),
      errors,
      absent,
    };
  });
  expect(result).toMatchObject({
    retry: 1,
    loserStatus: "failed",
    failureStatus: "failed",
    atomic: true,
    reopened: true,
    absent: null,
    errors: [
      "duplicate-create",
      "invalid-save",
      "invalid-save",
      "invalid-save",
      "failed-create",
    ],
  });
  expect(result.losingRecovery).toContain("Losing text");
});
