import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

type Scenario =
  | {
      mode: "fail";
      point: "after-safety" | "after-stage" | "before-switch" | "after-switch";
    }
  | { mode: "quota"; point: "after-stage" }
  | {
      mode: "edit";
      point: "after-verification" | "after-safety" | "before-activation";
    };

/**
 * Verify a real downloaded package, then start another book while a fault or
 * a competing edit lands at one handoff step. Afterwards the prior book must
 * still be active and intact, and a retry (re-verified after an edit) must
 * succeed with exactly one active book.
 */
async function runHandoff(scenario: Scenario) {
  const writingPath = "/src/platform/browser/writing-repository.ts";
  const backupPath = "/src/platform/browser/backup-repository.ts";
  const bookPath = "/src/features/book/index.ts";
  const recoveryPath = "/src/features/recovery/index.ts";
  const {
    BrowserWritingRepository,
  }: typeof import("../../src/platform/browser/writing-repository") =
    await import(writingPath);
  const {
    BrowserBackupRepository,
  }: typeof import("../../src/platform/browser/backup-repository") =
    await import(backupPath);
  const book: typeof import("../../src/features/book") = await import(bookPath);
  const recovery: typeof import("../../src/features/recovery") = await import(
    recoveryPath
  );
  const name = `replacement-${crypto.randomUUID()}`;
  const ports = {
    id: () => crypto.randomUUID(),
    now: () => "2026-12-09T12:00:00.000Z",
  };
  const writer = new BrowserWritingRepository(name);
  const session = new book.WritingSession(
    await writer.create(book.createWritingBook("UTC", ports)),
    writer,
    ports,
  );
  session.edit("Irreplaceable chapter");
  await session.flush();
  const reader = new BrowserBackupRepository(name);
  const verify = async () => {
    const current = await reader.snapshot();
    if (!current) throw new Error("No current book");
    const downloaded = await recovery.encodeBackup(current);
    const check = recovery.verifyReplacementBackup(
      await reader.snapshot(),
      await recovery.decodeBackup(downloaded),
    );
    if (check.kind !== "verified") throw new Error(check.reason);
    return check;
  };
  const edit = async () => {
    session.edit("Edited after verification");
    await session.flush();
  };
  const check = await verify();
  const faulty = new BrowserBackupRepository(name, {
    // Throw synchronously so in-transaction faults abort their transaction;
    // only the between-transaction "after-safety" point may await an edit.
    fault: (point) => {
      if (point !== scenario.point) return;
      if (scenario.mode === "fail") throw new Error(`Injected at ${point}`);
      if (scenario.mode === "quota")
        throw new DOMException("Storage is full", "QuotaExceededError");
      return edit();
    },
  });
  const repository: import("../../src/features/recovery").BackupRepository =
    scenario.point === "before-activation"
      ? {
          snapshot: () => faulty.snapshot(),
          history: () => faulty.history(),
          candidates: () => faulty.candidates(),
          activate: (id) => faulty.activate(id),
          stage: async (snapshot, options) => {
            const id = await faulty.stage(snapshot, options);
            await edit();
            return id;
          },
        }
      : faulty;
  if (scenario.point === "after-verification") await edit();
  const nextBook = () =>
    book.createStartingBook(
      { title: "Second book", author: "", template: "light", goal: null },
      "UTC",
      ports,
    );
  let failure = "";
  try {
    await recovery.startAnotherBook(repository, check, nextBook());
  } catch (error) {
    failure = error instanceof Error ? `${error.name}: ${error.message}` : "?";
  }
  const after = book.savedWritingBookSchema.parse(await writer.load());
  const afterFailure = {
    title: after.book.title,
    text: book.chapterText(after.book),
  };
  // A stale verification can never authorize a later attempt.
  let staleRetry = "";
  try {
    await recovery.startAnotherBook(reader, check, nextBook());
  } catch (error) {
    staleRetry = error instanceof Error ? error.name : "?";
  }
  if (staleRetry)
    await recovery.startAnotherBook(reader, await verify(), nextBook());
  const final = await reader.snapshot();
  session.edit("Stale writer after replacement");
  await session.flush();
  const result = {
    failure,
    afterFailure,
    staleRetry,
    activeTitle: final?.active.book.title,
    activeChapters: final ? book.orderedChapters(final.active.book).length : 0,
    activeHistory: final?.active.book.activity.length,
    retainedPrior: (await reader.legacyHistory()).some(
      (record) =>
        record.saved.book.title === "My book" &&
        book.chapterText(record.saved.book) === afterFailure.text,
    ),
    staleWriter: session.state.status,
  };
  faulty.close();
  reader.close();
  await writer.destroy();
  return result;
}

const failures = [
  "after-safety",
  "after-stage",
  "before-switch",
  "after-switch",
] as const;
for (const point of failures)
  test(`a failure ${point} keeps the prior book active and a retry succeeds`, async ({
    page,
  }) => {
    await openBook(page);
    const scenario: Scenario = { mode: "fail", point };
    const result = await page.evaluate(runHandoff, scenario);
    expect(result).toEqual({
      failure: `Error: Injected at ${point}`,
      afterFailure: { title: "My book", text: "Irreplaceable chapter" },
      staleRetry: "",
      activeTitle: "Second book",
      activeChapters: 6,
      activeHistory: 0,
      retainedPrior: true,
      staleWriter: "failed",
    });
  });

const edits = [
  "after-verification",
  "after-safety",
  "before-activation",
] as const;
for (const point of edits)
  test(`an edit arriving ${point} invalidates verification and is preserved`, async ({
    page,
  }) => {
    await openBook(page);
    const scenario: Scenario = { mode: "edit", point };
    const result = await page.evaluate(runHandoff, scenario);
    expect(result.failure).toMatch(
      point === "after-verification"
        ? /^OutdatedBackupError/
        : /saved book or editing control changed/,
    );
    expect(result).toMatchObject({
      afterFailure: { title: "My book", text: "Edited after verification" },
      staleRetry: "OutdatedBackupError",
      activeTitle: "Second book",
      activeChapters: 6,
      activeHistory: 0,
      retainedPrior: true,
      staleWriter: "failed",
    });
  });

test("insufficient space while staging keeps the prior book active", async ({
  page,
}) => {
  await openBook(page);
  const scenario: Scenario = { mode: "quota", point: "after-stage" };
  const result = await page.evaluate(runHandoff, scenario);
  // Dexie may wrap the browser error; its name is what reaches the author.
  expect(result.failure).toMatch(/^QuotaExceededError/);
  expect(result).toMatchObject({
    afterFailure: { title: "My book", text: "Irreplaceable chapter" },
    staleRetry: "",
    activeTitle: "Second book",
    retainedPrior: true,
  });
});
