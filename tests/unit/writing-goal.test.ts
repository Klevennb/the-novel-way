import { expect, test } from "vitest";
import {
  createWritingBook,
  goalSummary,
  goalMessage,
  writingGoalSchema,
  WritingSession,
  changeChapters,
  type WritingBook,
  type SavedWritingBook,
  type WritingRepository,
} from "../../src/features/book";
import { editWritingBook } from "../../src/features/book/writing-book";

test("a daily suggestion stays steady as writing changes and adapts the next day", () => {
  let sequence = 0;
  let now = "2026-12-10T12:00:00.000Z";
  const ports = { id: () => `goal-${++sequence}`, now: () => now };
  const book = createWritingBook("UTC", ports);
  book.goal = { target: 10, start: "2026-12-10", end: "2026-12-12" };
  expect(goalSummary(book, now)).toMatchObject({
    kind: "active",
    dailyTarget: 4,
  });
  const written = editWritingBook(book, "One two three four five six", ports);
  expect(goalSummary(written, now)).toMatchObject({
    kind: "active",
    dailyTarget: 4,
    remaining: 4,
  });
  now = "2026-12-11T12:00:00.000Z";
  expect(goalSummary(written, now)).toMatchObject({
    kind: "active",
    dailyTarget: 2,
  });
});

test.each([
  [
    "2026-12-09T12:00:00.000Z",
    { kind: "upcoming", start: "2026-12-10", remaining: 10 },
  ],
  [
    "2026-12-10T12:00:00.000Z",
    { kind: "active", dailyTarget: 10, remaining: 10 },
  ],
  ["2026-12-11T12:00:00.000Z", { kind: "overdue", remaining: 10 }],
])("one-day goals have safe start/end boundaries at %s", (now, expected) => {
  const book = createWritingBook("UTC", { id: () => "unused", now: () => now });
  book.goal = { target: 10, start: "2026-12-10", end: "2026-12-10" };
  expect(goalSummary(book, now)).toEqual(expected);
  expect(goalMessage(goalSummary(book, now))).toBeTruthy();
});

test.each(["2026-03-08", "2026-11-01"])(
  "DST date %s uses calendar days and midnight in the book timezone",
  (date) => {
    let sequence = 0;
    let now = `${date}T06:30:00.000Z`;
    const ports = { id: () => `dst-${++sequence}`, now: () => now };
    const book = createWritingBook("America/Chicago", ports);
    const end = date === "2026-03-08" ? "2026-03-09" : "2026-11-02";
    book.goal = { target: 10, start: date, end };
    const written = editWritingBook(book, "one two three four", ports);
    expect(goalSummary(written, now)).toMatchObject({ dailyTarget: 5 });
    now = `${end}T04:59:59.000Z`;
    expect(goalSummary(written, now)).toMatchObject({ dailyTarget: 5 });
    now = `${end}T06:00:00.000Z`;
    expect(goalSummary(written, now)).toMatchObject({ dailyTarget: 6 });
  },
);

test("deletion and structural changes hold today's pace and adjust tomorrow, with no-goal and completion modes", () => {
  let sequence = 0;
  let now = "2026-12-09T12:00:00.000Z";
  const ports = { id: () => `states-${++sequence}`, now: () => now };
  let book: WritingBook = createWritingBook("UTC", ports);
  book = editWritingBook(book, "one two three four five six", ports);
  expect(goalSummary(book, now)).toEqual({ kind: "none" });
  expect(goalMessage(goalSummary(book, now))).toContain("still tracked");
  book.goal = { target: 10, start: "2026-12-10", end: "2026-12-12" };
  now = "2026-12-10T12:00:00.000Z";
  expect(goalSummary(book, now)).toMatchObject({ dailyTarget: 2 });
  book = editWritingBook(book, "one two", ports);
  expect(goalSummary(book, now)).toMatchObject({ dailyTarget: 2 });
  const id = book.chapter?.id;
  if (!id) throw new Error("Missing chapter");
  book = changeChapters(book, { kind: "remove", id }, ports);
  expect(goalSummary(book, now)).toMatchObject({ dailyTarget: 2 });
  now = "2026-12-11T12:00:00.000Z";
  expect(goalSummary(book, now)).toMatchObject({ dailyTarget: 5 });
  book = changeChapters(book, { kind: "restore", id }, ports);
  book = editWritingBook(
    book,
    "one two three four five six seven eight nine ten eleven",
    ports,
  );
  expect(goalSummary(book, now)).toEqual({ kind: "complete", remaining: 0 });
  expect(goalMessage(goalSummary(book, now))).toContain("complete");
  expect(book.chapter?.status).toBeUndefined();
  now = "2026-12-20T12:00:00.000Z";
  expect(goalSummary(book, now)).toEqual({ kind: "complete", remaining: 0 });
});

test.each([
  { target: 0, start: "2026-12-10", end: "2026-12-12" },
  { target: 1.5, start: "2026-12-10", end: "2026-12-12" },
  { target: 10, start: "2026-12-12", end: "2026-12-10" },
  { target: 10, start: "2026-02-29", end: "2026-03-01" },
  { target: 10, start: "2026-04-31", end: "2026-05-01" },
])("rejects invalid goal %j", (goal) => {
  expect(writingGoalSchema.safeParse(goal).success).toBe(false);
});

test("an explicit edit resets today's suggestion and survives saving and reopening", async () => {
  let sequence = 0;
  const ports = {
    id: () => `edit-${++sequence}`,
    now: () => "2026-12-10T12:00:00.000Z",
  };
  const book = createWritingBook("UTC", ports);
  book.goal = { target: 10, start: "2026-12-10", end: "2026-12-12" };
  let saved: SavedWritingBook = { revision: 0, book };
  const repository: WritingRepository = {
    load: async () => saved,
    create: async () => saved,
    save: async (revision, next) =>
      (saved = structuredClone({ revision: revision + 1, book: next })),
  };
  const session = new WritingSession(saved, repository, ports);
  session.edit("One two three four five six");
  session.updateGoal({ target: 10, start: "2026-12-10", end: "2026-12-12" });
  expect(goalSummary(session.state.book, ports.now())).toMatchObject({
    dailyTarget: 2,
  });
  session.edit("One two three four five six seven");
  await session.flush();
  const reopened = new WritingSession(saved, repository, ports);
  expect(goalSummary(reopened.state.book, ports.now())).toMatchObject({
    dailyTarget: 2,
    remaining: 3,
  });
  expect(reopened.state.book.activity).toHaveLength(2);
});
