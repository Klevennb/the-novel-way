import { expect, test } from "vitest";
import { createWritingBook, goalSummary, WritingSession, type SavedWritingBook, type WritingRepository } from "../../src/features/book";
import { editWritingBook } from "../../src/features/book/writing-book";

test("a daily suggestion stays steady as writing changes and adapts the next day", () => {
  let sequence = 0;
  let now = "2026-12-10T12:00:00.000Z";
  const ports = { id: () => `goal-${++sequence}`, now: () => now };
  const book = createWritingBook("UTC", ports);
  book.goal = { target: 10, start: "2026-12-10", end: "2026-12-12" };
  expect(goalSummary(book, now)).toMatchObject({ kind: "active", dailyTarget: 4 });
  const written = editWritingBook(book, "One two three four five six", ports);
  expect(goalSummary(written, now)).toMatchObject({ kind: "active", dailyTarget: 4, remaining: 4 });
  now = "2026-12-11T12:00:00.000Z";
  expect(goalSummary(written, now)).toMatchObject({ kind: "active", dailyTarget: 2 });
});

test("an explicit edit resets today's suggestion and survives saving and reopening", async () => {
  let sequence = 0;
  const ports = { id: () => `edit-${++sequence}`, now: () => "2026-12-10T12:00:00.000Z" };
  const book = createWritingBook("UTC", ports);
  book.goal = { target: 10, start: "2026-12-10", end: "2026-12-12" };
  let saved: SavedWritingBook = { revision: 0, book };
  const repository: WritingRepository = { load: async () => saved, create: async () => saved,
    save: async (revision, next) => (saved = structuredClone({ revision: revision + 1, book: next })) };
  const session = new WritingSession(saved, repository, ports);
  session.edit("One two three four five six");
  session.updateGoal({ target: 10, start: "2026-12-10", end: "2026-12-12" });
  expect(goalSummary(session.state.book, ports.now())).toMatchObject({ dailyTarget: 2 });
  session.edit("One two three four five six seven");
  await session.flush();
  const reopened = new WritingSession(saved, repository, ports);
  expect(goalSummary(reopened.state.book, ports.now())).toMatchObject({ dailyTarget: 2, remaining: 3 });
  expect(reopened.state.book.activity).toHaveLength(2);
});
