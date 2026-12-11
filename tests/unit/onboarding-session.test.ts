import { expect, test } from "vitest";
import {
  createStartingBook,
  WritingSession,
  openWritingBook,
  type SavedWritingBook,
  type WritingRepository,
} from "../../src/features/book";
import { encodeBackup, decodeBackup } from "../../src/features/recovery";

function fixture() {
  let id = 0;
  const ports = {
    id: () => `session-${++id}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createStartingBook(
      {
        title: "Story",
        author: "",
        template: "three-act",
        goal: { target: 50000, start: "2026-12-04", end: "2027-01-02" },
      },
      "UTC",
      ports,
    ),
  };
  const repository: WritingRepository = {
    load: async () => saved,
    create: async () => saved,
    save: async (revision, book) =>
      (saved = structuredClone({ revision: revision + 1, book })),
  };
  return { saved, repository, ports };
}

test("metadata and writing in other chapters share save state without replacing private guidance or adding metadata activity", async () => {
  const { saved, repository, ports } = fixture();
  const session = new WritingSession(saved, repository, ports);
  session.updateMetadata("Renamed story", "Writer");
  expect(session.state.book.activity).toEqual([]);
  expect(session.state.status).toBe("unsaved");
  const second = saved.book.remainingChapters[0];
  if (!second) throw new Error("Missing chapter");
  session.selectChapter(second.id);
  session.edit("Two words");
  const note = session.state.book.notes.find(
    (item) => item.chapterId === second.id,
  );
  if (!note) throw new Error("Missing guidance");
  session.editNote(note.id, "My guidance", "A revised private plan");
  await session.flush();
  expect(session.state.status).toBe("saved");
  const opened = openWritingBook(await repository.load());
  expect(opened.kind).toBe("editable");
  expect(session.state.book).toMatchObject({
    title: "Renamed story",
    author: "Writer",
    activity: [{ chapterId: second.id, before: 0, after: 2 }],
  });
  expect(session.state.book.chapter?.document.blocks).toMatchObject([
    { runs: [] },
  ]);
  expect(session.activeChapter.document.blocks).toMatchObject([
    { runs: [{ text: "Two words" }] },
  ]);
  expect(() => session.updateMetadata(" ", "Writer")).toThrow();
  expect(() => session.selectChapter("missing")).toThrow();
});

test("full backups preserve every chapter, group, goal, and private prompt", async () => {
  const { saved } = fixture();
  const snapshot = { active: saved, recovery: [] };
  expect(await decodeBackup(await encodeBackup(snapshot))).toEqual(snapshot);
});

test("invalid chapter identities, group references, and unknown additional content remain recoverable", () => {
  const { saved } = fixture();
  const second = saved.book.remainingChapters[0];
  const group = saved.book.groups[0];
  if (!second || !group) throw new Error("Missing outline");
  for (const book of [
    { ...saved.book, remainingChapters: [saved.book.chapter] },
    { ...saved.book, groups: [group, group] },
    { ...saved.book, groups: [{ ...group, chapterIds: ["unknown"] }] },
    {
      ...saved.book,
      groups: [{ ...group, chapterIds: [second.id, second.id] }],
    },
    {
      ...saved.book,
      remainingChapters: [{ ...second, document: { version: 99, blocks: [] } }],
    },
  ]) {
    const raw = { ...saved, book };
    expect(openWritingBook(raw)).toEqual({ kind: "recovery", raw });
  }
});

test("failed metadata saves retain details and retry without changing content, and read-only commands cannot write", async () => {
  const { saved, repository, ports } = fixture();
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
  session.updateMetadata("New title", "New author");
  await session.flush();
  expect(session.state.status).toBe("failed");
  expect(JSON.parse(session.recoveryDownload()).book.title).toBe("New title");
  expect(await repository.load()).toEqual(saved);
  fail = false;
  await session.flush();
  expect(session.state.status).toBe("saved");
  expect(session.state.book.activity).toEqual([]);
  const readonly = new WritingSession(saved, repository, ports, false);
  readonly.updateMetadata("Forbidden", "");
  expect(readonly.state.book.title).toBe("Story");
});

test("schema-two content and private notes normalize without rewriting original bytes", () => {
  const { saved } = fixture();
  const legacy = { revision: 4, book: { ...saved.book, schemaVersion: 2 } };
  for (const key of [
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
  // A schema-two book has just its original chapter and its own notes.
  legacy.book.notes = legacy.book.notes.filter(
    (note) => note.chapterId === legacy.book.chapter?.id,
  );
  const before = JSON.stringify(legacy);
  const opened = openWritingBook(legacy);
  expect(opened).toMatchObject({
    kind: "editable",
    saved: {
      revision: 4,
      book: {
        schemaVersion: 11,
        ideaBoard: {
          cards: [],
          connections: [],
          cardTrash: [],
          connectionTrash: [],
        },
        author: "",
        remainingChapters: [],
        groups: [],
        goal: null,
        notes: [
          {
            body: "Act I: Show your character in a familiar setting. Find a small detail that reveals an unspoken need.",
          },
        ],
      },
    },
  });
  expect(JSON.stringify(legacy)).toBe(before);
});
