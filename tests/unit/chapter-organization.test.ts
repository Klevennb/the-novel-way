import { expect, test } from "vitest";
import {
  createWritingBook,
  WritingSession,
  orderedChapters,
  openWritingBook,
  type SavedWritingBook,
} from "../../src/features/book";

test("chapters keep identity through ordering, deletion to empty manuscript, and recovery", async () => {
  let id = 0;
  const ports = {
    id: () => `chapter-${++id}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  const session = new WritingSession(
    saved,
    {
      load: async () => saved,
      create: async () => saved,
      save: async (revision, book) =>
        (saved = structuredClone({ revision: revision + 1, book })),
    },
    ports,
  );
  const first = session.activeChapter.id;
  session.edit("word ".repeat(2000).trim());
  const note = session.addNote();
  if (!note) throw new Error("Missing note");
  session.editNote(note, "Plan", "Keep this private");
  session.changeChapters({ kind: "remove", id: first });
  expect(orderedChapters(session.state.book)).toEqual([]);
  expect(session.state.book.activity.at(-1)).toMatchObject({
    kind: "chapter-removed",
    chapterId: first,
    before: 2000,
    after: 0,
  });
  await session.flush();
  expect(openWritingBook(saved).kind).toBe("editable");
  session.changeChapters({ kind: "create", title: "New material" });
  const newer = session.activeChapter.id;
  session.edit("New writing");
  session.changeChapters({ kind: "restore", id: first });
  expect(orderedChapters(session.state.book).map((c) => c.id)).toEqual([
    first,
    newer,
  ]);
  expect(session.state.book.notes).toContainEqual(
    expect.objectContaining({
      id: note,
      chapterId: first,
      body: "Keep this private",
    }),
  );
  expect(session.state.book.activity.at(-1)).toMatchObject({
    kind: "chapter-restored",
    before: 0,
    after: 2000,
  });
  await session.flush();
  expect(openWritingBook(saved).kind).toBe("editable");
});

test("chapter metadata, act membership and keyboard order preserve text and never count as growth", () => {
  let sequence = 0;
  const ports = {
    id: () => `move-${++sequence}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  const saved = { revision: 0, book: createWritingBook("UTC", ports) };
  const session = new WritingSession(
    saved,
    {
      load: async () => saved,
      create: async () => saved,
      save: async () => saved,
    },
    ports,
  );
  const first = session.activeChapter.id;
  session.edit("two words");
  session.changeChapters({ kind: "create", title: "Second" });
  const second = orderedChapters(session.state.book)[1]?.id;
  if (!second) throw new Error("Missing second chapter");
  session.changeChapters({ kind: "create-group", title: "Act one" });
  const groupId = session.state.book.groups[0]?.id;
  if (!groupId) throw new Error("Missing act");
  session.changeChapters({ kind: "assign-group", id: second, groupId });
  // The first step up crosses out of the act, keeping the chapter's place;
  // the next one changes the order.
  session.changeChapters({ kind: "move", id: second, direction: "up" });
  expect(orderedChapters(session.state.book).map((c) => c.id)).toEqual([
    first,
    second,
  ]);
  expect(session.state.book.groups[0]?.chapterIds).toEqual([]);
  session.changeChapters({ kind: "move", id: second, direction: "up" });
  expect(orderedChapters(session.state.book).map((c) => c.id)).toEqual([
    second,
    first,
  ]);
  session.changeChapters({ kind: "assign-group", id: second, groupId });
  for (const status of [
    "Complete",
    "Revising",
    "Drafting",
    "Not started",
  ] as const)
    session.changeChapters({
      kind: "update",
      id: first,
      title: "Renamed",
      status,
      wordTarget: 1,
    });
  expect(orderedChapters(session.state.book)[1]).toMatchObject({
    title: "Renamed",
    status: "Not started",
    wordTarget: 1,
  });
  expect(session.state.book.activity).toHaveLength(1);
  expect(openWritingBook({ revision: 0, book: session.state.book }).kind).toBe(
    "editable",
  );
  for (const wordTarget of [0, -1, 1.5, NaN, Infinity]) {
    const before = session.state;
    expect(() =>
      session.changeChapters({
        kind: "update",
        id: first,
        title: "Title",
        status: "Complete",
        wordTarget,
      }),
    ).toThrow();
    expect(session.state).toEqual(before);
  }
  expect(() =>
    session.changeChapters({
      kind: "assign-group",
      id: first,
      groupId: "absent",
    }),
  ).toThrow();
  session.changeChapters({ kind: "assign-group", id: second, groupId: null });
  expect(session.state.book.groups[0]?.chapterIds).toEqual([]);
});

test("trashed content is validated against the structural removal count and remains outside manuscript projections", () => {
  let id = 0;
  const ports = {
    id: () => `trash-${++id}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  const saved = { revision: 0, book: createWritingBook("UTC", ports) };
  const session = new WritingSession(
    saved,
    {
      load: async () => saved,
      create: async () => saved,
      save: async () => saved,
    },
    ports,
  );
  const chapterId = session.activeChapter.id;
  session.edit("original text");
  session.changeChapters({ kind: "remove", id: chapterId });
  // Session state is frozen; corrupt a copy of it.
  const book = structuredClone(session.state.book);
  const chapter = book.trash[0]?.chapter;
  if (!chapter) throw new Error("Missing trash");
  chapter.document.blocks = [
    {
      id: "replacement",
      kind: "paragraph",
      runs: [{ text: "changed count here", marks: [] }],
    },
  ];
  expect(openWritingBook({ revision: 0, book }).kind).toBe("recovery");
});

test("public chapter commands reject invalid targets without mutating their input", async () => {
  const { changeChapters } = await import("../../src/features/book");
  let id = 0;
  const ports = {
    id: () => `public-${++id}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  const book = createWritingBook("UTC", ports);
  const original = structuredClone(book);
  expect(() =>
    changeChapters(
      book,
      {
        kind: "update",
        id: book.chapter.id,
        title: "Title",
        status: "Complete",
        wordTarget: -1,
      },
      ports,
    ),
  ).toThrow();
  expect(book).toEqual(original);
});

test("chapter commands preserve invariants, boundaries, and trash through repeated recovery", async () => {
  const { changeChapters, manuscriptProjection, savedWritingBookSchema } =
    await import("../../src/features/book");
  let id = 0;
  const ports = {
    id: () => `invariant-${++id}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  const original = createWritingBook("UTC", ports);
  const first = original.chapter.id;
  let book = changeChapters(
    original,
    { kind: "create", title: "Second" },
    ports,
  );
  const second = book.remainingChapters[0]?.id;
  if (!second) throw new Error("Missing second chapter");
  book = changeChapters(
    book,
    { kind: "move", id: first, direction: "down" },
    ports,
  );
  expect(orderedChapters(book).map((c) => c.id)).toEqual([second, first]);
  expect(
    changeChapters(book, { kind: "move", id: first, direction: "down" }, ports),
  ).toEqual(book);
  expect(
    changeChapters(book, { kind: "move", id: second, direction: "up" }, ports),
  ).toEqual(book);
  for (const command of [
    { kind: "create", title: " " },
    { kind: "create-group", title: " " },
    { kind: "remove", id: "missing" },
    { kind: "restore", id: "missing" },
    {
      kind: "update",
      id: first,
      title: " ",
      status: "Drafting",
      wordTarget: null,
    },
  ] as const)
    expect(() => changeChapters(book, command, ports)).toThrow();
  book = changeChapters(book, { kind: "remove", id: first }, ports);
  book = changeChapters(book, { kind: "remove", id: second }, ports);
  book = changeChapters(book, { kind: "restore", id: first }, ports);
  expect(orderedChapters(book).map((c) => c.id)).toEqual([first]);
  expect(manuscriptProjection(book).chapters.map((c) => c.id)).toEqual([first]);
  expect(() =>
    changeChapters(book, { kind: "restore", id: first }, ports),
  ).toThrow();
  const badBooks = [
    { ...book, remainingChapters: [book.chapter] },
    { ...book, chapter: null, remainingChapters: [original.chapter] },
    { ...book, groups: [{ id: "group", title: "Act", chapterIds: [second] }] },
    { ...book, trash: [...book.trash, ...book.trash] },
    {
      ...book,
      activity: book.activity.filter((a) => a.kind !== "chapter-restored"),
    },
  ];
  for (const invalid of badBooks)
    expect(
      savedWritingBookSchema.safeParse({ revision: 0, book: invalid }).success,
    ).toBe(false);
  const readonly = new WritingSession(
    { revision: 0, book },
    {
      load: async () => null,
      create: async () => {
        throw new Error("Unexpected write");
      },
      save: async () => {
        throw new Error("Unexpected write");
      },
    },
    ports,
    false,
  );
  readonly.changeChapters({ kind: "remove", id: first });
  expect(readonly.state.book).toEqual(book);
});

test("transaction validation prevents erasure, rewriting trash or history, and unlabeled structural changes", async () => {
  const { changeChapters, validateWritingTransition } =
    await import("../../src/features/book");
  let id = 0;
  const ports = {
    id: () => `preserve-${++id}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  const original = createWritingBook("UTC", ports);
  const chapterId = original.chapter.id;
  const deleted = changeChapters(
    original,
    { kind: "remove", id: chapterId },
    ports,
  );
  expect(() => validateWritingTransition(original, deleted)).not.toThrow();
  const restored = changeChapters(
    deleted,
    { kind: "restore", id: chapterId },
    ports,
  );
  expect(() => validateWritingTransition(deleted, restored)).not.toThrow();
  const entry = deleted.trash[0];
  if (!entry) throw new Error("Missing trash");
  const text = {
    version: 1 as const,
    blocks: [
      {
        id: "changed",
        kind: "paragraph" as const,
        runs: [{ text: "Unexpected writing", marks: [] }],
      },
    ],
  };
  for (const next of [
    { ...original, id: "other" },
    { ...original, chapter: null },
    { ...original, chapter: { ...original.chapter, document: text } },
    { ...deleted, activity: [] },
    { ...deleted, activity: [...deleted.activity, ...deleted.activity] },
    { ...deleted, trash: [{ ...entry, index: 9 }] },
    {
      ...deleted,
      activity: deleted.activity.map((a) => ({
        ...a,
        kind: "writing" as const,
      })),
    },
  ])
    expect(() => validateWritingTransition(original, next)).toThrow();
  for (const next of [
    { ...deleted, trash: [] },
    { ...deleted, activity: [] },
    { ...deleted, trash: [{ ...entry, index: 8 }] },
    {
      ...deleted,
      trash: [{ ...entry, chapter: { ...entry.chapter, title: "Overwrite" } }],
    },
    {
      ...deleted,
      notes: [
        {
          id: "new",
          chapterId,
          title: "",
          body: "Overwrite",
          anchor: { kind: "chapter" as const },
        },
      ],
    },
    { ...restored, activity: deleted.activity },
  ])
    expect(() => validateWritingTransition(deleted, next)).toThrow();
  const extra = { ...original.chapter, id: "new", document: text };
  expect(() =>
    validateWritingTransition(original, {
      ...original,
      remainingChapters: [extra],
    }),
  ).toThrow();
});

test("legacy normalization has a stable representation for staged restore baseline comparisons", async () => {
  const { savedWritingBookSchema } = await import("../../src/features/book");
  let id = 0;
  const ports = {
    id: () => `legacy-${++id}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  const legacy = {
    revision: 3,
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
  const once = savedWritingBookSchema.parse(legacy);
  expect(JSON.stringify(savedWritingBookSchema.parse(once))).toBe(
    JSON.stringify(once),
  );
});

test("reordering keeps the active chapter even before explicit selection", () => {
  let id = 0;
  const ports = {
    id: () => `active-${++id}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  const saved = { revision: 0, book: createWritingBook("UTC", ports) };
  const session = new WritingSession(
    saved,
    {
      load: async () => saved,
      create: async () => saved,
      save: async () => saved,
    },
    ports,
  );
  const first = session.activeChapter.id;
  session.edit("The active draft");
  session.changeChapters({ kind: "create", title: "Other" });
  const other = session.state.book.remainingChapters[0]?.id;
  if (!other) throw new Error("Missing other chapter");
  session.changeChapters({ kind: "move", id: other, direction: "up" });
  expect(session.activeChapter.id).toBe(first);
  expect(session.activeChapter.document.blocks).toMatchObject([
    { runs: [{ text: "The active draft" }] },
  ]);
});
