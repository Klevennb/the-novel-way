import { expect, test } from "vitest";
import {
  createStartingBook,
  WritingSession,
  openWritingBook,
  goalSummary,
  type SavedWritingBook,
  type WritingRepository,
} from "../../src/features/book";
import {
  createTransfer,
  decodeBackup,
  decodeTransfer,
  encodeBackup,
  encodeTransfer,
} from "../../src/features/recovery";

function fixture() {
  let id = 0;
  const ports = {
    id: () => `persist-${++id}`,
    now: () => "2026-12-10T12:00:00.000Z",
  };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createStartingBook(
      {
        title: "My book",
        author: "",
        template: "blank",
        goal: { target: 10, start: "2026-12-10", end: "2026-12-12" },
      },
      "UTC",
      ports,
    ),
  };
  const repository: WritingRepository = {
    load: async () => structuredClone(saved),
    create: async () => saved,
    save: async (revision, book) =>
      (saved = structuredClone({ revision: revision + 1, book })),
  };
  return { saved, ports, repository };
}

test("onboarding goals, explicit edits and their daily pace survive full backups and transfers including retained copies", async () => {
  const { saved, ports, repository } = fixture();
  const session = new WritingSession(saved, repository, ports);
  expect(session.state.book.goal).toEqual(saved.book.goal);
  session.edit("One two three four five six");
  session.updateGoal(saved.book.goal);
  await session.flush();
  const opened = openWritingBook(await repository.load());
  if (opened.kind !== "editable") throw new Error("Cannot reopen");
  const snapshot = {
    active: opened.saved,
    recovery: [
      {
        id: "00000000-0000-4000-8000-000000000001",
        createdAt: ports.now(),
        saved: opened.saved,
      },
    ],
  };
  const backup = await decodeBackup(await encodeBackup(snapshot));
  const transfer = decodeTransfer(
    encodeTransfer(createTransfer(snapshot, ports.now())),
  );
  for (const copy of [
    backup.active,
    backup.recovery[0]?.saved,
    transfer.active,
    transfer.recovery[0]?.saved,
  ]) {
    expect(copy).toEqual(opened.saved);
    if (!copy) throw new Error("Missing copy");
    expect(goalSummary(copy.book, ports.now())).toMatchObject({
      kind: "active",
      dailyTarget: 2,
    });
    expect(goalSummary(copy.book, "2026-12-11T12:00:00.000Z")).toMatchObject({
      dailyTarget: 2,
    });
  }
});

test("failed goal saves retain unsaved input and recover on retry; invalid and read-only commands preserve the book", async () => {
  const { saved, ports, repository } = fixture();
  let fail = true;
  const session = new WritingSession(
    saved,
    {
      ...repository,
      save: async (...args) => {
        if (fail) throw new Error("No space");
        return repository.save(...args);
      },
    },
    ports,
  );
  expect(() =>
    session.updateGoal({ target: -1, start: "2026-12-10", end: "2026-12-09" }),
  ).toThrow();
  expect(session.state.status).toBe("saved");
  session.updateGoal({ target: 20, start: "2026-12-10", end: "2026-12-12" });
  await session.flush();
  expect(session.state.status).toBe("failed");
  expect(JSON.parse(session.recoveryDownload()).book.goal.target).toBe(20);
  expect(await repository.load()).toEqual(saved);
  fail = false;
  await session.flush();
  expect(session.state.status).toBe("saved");
  const readonly = new WritingSession(saved, repository, ports, false);
  readonly.updateGoal(null);
  expect(readonly.state.book.goal).toEqual(saved.book.goal);
  session.updateGoal(null);
  expect(session.state.book.goalBaseline).toBeUndefined();
  await session.flush();
  expect(session.state.book.activity).toEqual([]);
  expect(session.state.book.goal).toBeNull();
});

test("schema-eight books and transfers normalize without rewriting their input; malformed baselines need recovery", () => {
  const { saved, ports } = fixture();
  const legacy = { ...saved, book: { ...saved.book, schemaVersion: 8 } };
  Reflect.deleteProperty(legacy.book, "ideaBoard");
  Reflect.deleteProperty(legacy.book, "mindMaps");
  const original = JSON.stringify(legacy);
  expect(openWritingBook(legacy)).toMatchObject({
    kind: "editable",
    saved: { book: { schemaVersion: 11, goal: saved.book.goal } },
  });
  expect(JSON.stringify(legacy)).toBe(original);
  const transfer = createTransfer({ active: saved, recovery: [] }, ports.now());
  const bytes = new TextEncoder().encode(
    JSON.stringify({ ...transfer, schemaVersion: 8, active: legacy }),
  );
  expect(decodeTransfer(bytes).active.book.schemaVersion).toBe(11);
  for (const goalBaseline of [
    { date: "2026-02-30", words: 0 },
    { date: "2026-12-10", words: -1 },
  ]) {
    expect(
      openWritingBook({ ...saved, book: { ...saved.book, goalBaseline } }).kind,
    ).toBe("recovery");
  }
  expect(
    openWritingBook({
      ...saved,
      book: {
        ...saved.book,
        goal: null,
        goalBaseline: { date: "2026-12-10", words: 0 },
      },
    }).kind,
  ).toBe("recovery");
});

test("both published schema-nine shapes migrate, and board edits retain the goal baseline across backup and transfer", async () => {
  const { saved, ports, repository } = fixture();
  const session = new WritingSession(saved, repository, ports);
  session.edit("One two three four five six");
  session.updateGoal(saved.book.goal);
  const goalOnly = {
    revision: 1,
    book: { ...session.state.book, schemaVersion: 9 },
  };
  Reflect.deleteProperty(goalOnly.book, "ideaBoard");
  Reflect.deleteProperty(goalOnly.book, "mindMaps");
  const original = JSON.stringify(goalOnly);
  expect(openWritingBook(goalOnly)).toMatchObject({
    kind: "editable",
    saved: {
      book: {
        schemaVersion: 11,
        goalBaseline: { words: 6 },
        ideaBoard: { cards: [] },
      },
    },
  });
  expect(JSON.stringify(goalOnly)).toBe(original);
  session.changeIdeaBoard({
    kind: "create-card",
    cardKind: "idea",
    title: "Keep this idea",
    body: "Author material",
  });
  await session.flush();
  const current = { revision: 3, book: session.state.book };
  const boardOnly = { ...current, book: { ...current.book, schemaVersion: 9 } };
  Reflect.deleteProperty(boardOnly.book, "goalBaseline");
  Reflect.deleteProperty(boardOnly.book, "mindMaps");
  expect(openWritingBook(boardOnly)).toMatchObject({
    kind: "editable",
    saved: {
      book: {
        schemaVersion: 11,
        ideaBoard: { cards: [{ title: "Keep this idea" }] },
      },
    },
  });
  const snapshot = { active: current, recovery: [] };
  for (const restored of [
    await decodeBackup(await encodeBackup(snapshot)),
    decodeTransfer(encodeTransfer(createTransfer(snapshot, ports.now()))),
  ]) {
    expect(restored.active.book).toEqual(current.book);
    expect(goalSummary(restored.active.book, ports.now())).toMatchObject({
      dailyTarget: 2,
    });
    for (const legacy of [goalOnly, boardOnly]) {
      const raw = {
        ...createTransfer(snapshot, ports.now()),
        schemaVersion: 9,
        active: legacy,
      };
      const imported = decodeTransfer(
        new TextEncoder().encode(JSON.stringify(raw)),
      );
      expect(imported.active.book.schemaVersion).toBe(11);
    }
  }
});
