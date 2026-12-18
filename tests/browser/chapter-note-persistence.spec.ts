import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("legacy book bytes survive loading and note-only transactions preserve history with rollback", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const bookPath = "/src/features/book/index.ts";
    const repoPath = "/src/platform/browser/writing-repository.ts";
    const {
      createWritingBook,
      openWritingBook,
      WritingSession,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repoPath);
    const name = `legacy-notes-${crypto.randomUUID()}`;
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-04T12:00:00.000Z",
    };
    const legacy = {
      revision: 0,
      book: { ...createWritingBook("UTC", ports), schemaVersion: 1 },
    };
    for (const key of [
      "notes",
      "author",
      "remainingChapters",
      "groups",
      "goal",
      "trash",
      "writingPreferences",
      "ideaBoard",
      "mindMaps",
    ])
      Reflect.deleteProperty(legacy.book, key);
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(name, 10);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("books", { keyPath: "id" });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction("books", "readwrite");
        transaction.objectStore("books").add({ id: "active", payload: legacy });
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
        transaction.onerror = () => {
          db.close();
          reject(transaction.error);
        };
      };
    });
    let fail = false;
    const repository = new BrowserWritingRepository(name, () => {
      if (fail) throw new DOMException("No space", "QuotaExceededError");
    });
    const before = await repository.load();
    const opened = openWritingBook(before);
    if (opened.kind !== "editable") throw new Error("Legacy book did not open");
    await repository.claim({
      revision: 0,
      control: (await repository.inspect()).control,
    });
    const session = new WritingSession(opened.saved, repository, ports);
    const id = session.addNote();
    if (!id) throw new Error("Missing note");
    session.editNote(id, "Optional title", "A private note");
    await session.flush();
    const committed = await repository.load();
    fail = true;
    session.editNote(id, "", "Uncommitted note");
    await session.flush();
    const rolledBack = await repository.load();
    const failedStatus = session.state.status;
    fail = false;
    await session.flush();
    repository.close();
    const reopened = new BrowserWritingRepository(name);
    const final = await reopened.load();
    await reopened.destroy();
    return { before, legacy, committed, rolledBack, failedStatus, final, id };
  });
  expect(result.before).toEqual(result.legacy);
  expect(result.committed).toMatchObject({
    revision: 2,
    book: {
      schemaVersion: 12,
      activity: [],
      notes: [{ id: result.id, body: "A private note" }],
    },
  });
  expect(result.rolledBack).toEqual(result.committed);
  expect(result.failedStatus).toBe("failed");
  expect(result.final).toMatchObject({
    revision: 3,
    book: {
      activity: [],
      notes: [{ id: result.id, title: "", body: "Uncommitted note" }],
    },
  });
});

test("the print projection and generated PDF exclude private titles, bodies and attachment context", async ({
  page,
}) => {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).click();
  await page
    .getByRole("textbox", { name: "Chapter text", exact: true })
    .fill("Public manuscript text.");
  await page.getByRole("button", { name: "Add chapter note" }).click();
  await page
    .getByRole("textbox", { name: "Note title (optional)", exact: true })
    .fill("PRIVATE TITLE");
  await page
    .getByRole("textbox", { name: "Note text", exact: true })
    .fill("PRIVATE BODY");
  await expect(page.getByRole("status")).toHaveText("Saved");
  const result = await page.evaluate(async () => {
    const bookPath = "/src/features/book/index.ts";
    const printPath = "/src/features/print/index.ts";
    const repoPath = "/src/platform/browser/writing-repository.ts";
    const {
      openWritingBook,
      manuscriptProjection,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repoPath);
    const {
      generatePdf,
      openPdf,
      printManuscript,
      buildPrintInput,
      defaultPrintLayout,
    }: typeof import("../../src/features/print") = await import(printPath);
    const repo = new BrowserWritingRepository();
    const opened = openWritingBook(await repo.load());
    repo.close();
    if (opened.kind !== "editable") throw new Error("Book not open");
    const projection = manuscriptProjection(opened.saved.book);
    const manuscript = printManuscript(opened.saved.book);
    if (!manuscript) throw new Error("Nothing to print");
    const artifact = await generatePdf(
      buildPrintInput(manuscript, new Map(), defaultPrintLayout),
      { diagnostics: true },
    );
    const pdf = await openPdf(artifact.bytes);
    const metadata = await pdf.document.getMetadata();
    await pdf.close();
    return {
      projection,
      text: artifact.diagnostics?.text ?? "",
      metadata: JSON.stringify(metadata),
    };
  });
  expect(result.text).toContain("Public manuscript text.");
  expect(JSON.stringify(result)).not.toMatch(
    /PRIVATE TITLE|PRIVATE BODY|anchor|chapterId/,
  );
});
