import { openBook } from "./book-navigation";
import { test, expect } from "./fixtures";

test("v1 writing survives an additive upgrade and simultaneous claims select one writer", async ({
  page,
}) => {
  await openBook(page);
  const result = await page.evaluate(async () => {
    const repositoryPath = "/src/platform/browser/writing-repository.ts";
    const bookPath = "/src/features/book/index.ts";
    const {
      BrowserWritingRepository,
    }: typeof import("../../src/platform/browser/writing-repository") =
      await import(repositoryPath);
    const {
      createWritingBook,
      WritingSession,
      chapterText,
    }: typeof import("../../src/features/book") = await import(bookPath);
    const name = `control-migration-${crypto.randomUUID()}`;
    const ports = {
      id: () => crypto.randomUUID(),
      now: () => "2026-12-03T12:00:00.000Z",
    };
    const saved = { revision: 0, book: createWritingBook("UTC", ports) };
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(name, 10); // Dexie schema 1 uses native version 10.
      request.onupgradeneeded = () =>
        request.result.createObjectStore("books", { keyPath: "id" });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction("books", "readwrite");
        transaction.objectStore("books").add({ id: "active", payload: saved });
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
    const first = new BrowserWritingRepository(name);
    const second = new BrowserWritingRepository(name);
    const observed = await first.inspect();
    const claims = await Promise.allSettled([
      first.claim({ revision: 0, control: observed.control }),
      second.claim({ revision: 0, control: observed.control }),
    ]);
    const winner = claims[0]?.status === "fulfilled" ? first : second;
    const loser = winner === first ? second : first;
    const winnerSession = new WritingSession(saved, winner, ports);
    const loserSession = new WritingSession(saved, loser, ports);
    winnerSession.edit("Winner prose");
    loserSession.edit("Losing prose");
    await Promise.all([winnerSession.flush(), loserSession.flush()]);
    const staleRetryRejected = await loser
      .save(0, loserSession.state.book)
      .then(
        () => false,
        () => true,
      );
    const current = await winner.inspect();
    const revisionTakeoverRejected = await loser
      .claim({ revision: 0, control: current.control })
      .then(
        () => false,
        () => true,
      );
    await winner.release();
    const released = await loser.inspect();
    const reclaiming = loser.claim({ revision: 1, control: released.control });
    const fenced = loser.save(1, winnerSession.state.book).then(
      () => false,
      () => true,
    );
    await reclaiming;
    const generationRejected = await fenced;
    const raw = await winner.load();
    first.close();
    second.close();
    const reopened = new BrowserWritingRepository(name);
    const preserved = await reopened.load();
    await reopened.destroy();
    return {
      upgradedUnchanged: JSON.stringify(observed.raw) === JSON.stringify(saved),
      initialControl: observed.control,
      winners: claims.filter((item) => item.status === "fulfilled").length,
      text: chapterText(winnerSession.state.book),
      loser: loserSession.state.status,
      staleRetryRejected,
      revisionTakeoverRejected,
      generationRejected,
      reopened: JSON.stringify(raw) === JSON.stringify(preserved),
    };
  });
  expect(result).toEqual({
    upgradedUnchanged: true,
    initialControl: { owner: null, generation: 0 },
    winners: 1,
    text: "Winner prose",
    loser: "failed",
    staleRetryRejected: true,
    revisionTakeoverRejected: true,
    generationRejected: true,
    reopened: true,
  });
});
