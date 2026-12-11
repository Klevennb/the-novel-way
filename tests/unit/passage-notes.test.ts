import { expect, test } from "vitest";
import {
  createWritingBook,
  manuscriptProjection,
  openWritingBook,
  orderedChapters,
  WritingSession,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";
import {
  countWords,
  excerptOf,
  resolvePassage,
  type ManuscriptDocument,
} from "../../src/features/manuscript/content";
import { decodeBackup, encodeBackup } from "../../src/features/recovery";

function fixture() {
  let sequence = 0;
  const ports = {
    id: () => `passage-${++sequence}`,
    now: () => "2026-12-09T12:00:00.000Z",
  };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  const saves: WritingBook[] = [];
  let failing = false;
  const repository = {
    load: async () => structuredClone(saved),
    create: async (book: WritingBook) => (saved = { revision: 0, book }),
    save: async (revision: number, book: WritingBook) => {
      if (failing) throw new Error("Storage is full.");
      if (revision !== saved.revision) throw new Error("Revision conflict");
      saves.push(structuredClone(book));
      return (saved = structuredClone({ revision: revision + 1, book }));
    },
  };
  const session = new WritingSession(saved, repository, ports);
  session.edit("Hello brave world");
  const blockId = session.activeChapter.document.blocks[0]?.id ?? "missing";
  return {
    session,
    repository,
    blockId,
    saves,
    fail: (value: boolean) => (failing = value),
    committed: () => saved,
  };
}

function anchor(
  document: ManuscriptDocument,
  blockId: string,
  from: number,
  to: number,
) {
  const passage = resolvePassage(
    document,
    { blockId, offset: from },
    { blockId, offset: to },
  );
  if (!passage) throw new Error("Unresolvable fixture passage");
  return {
    kind: "range" as const,
    from: { blockId, offset: from },
    to: { blockId, offset: to },
    excerpt: excerptOf(passage.text),
    context: passage.context,
  };
}
const withText = (blockId: string, text: string): ManuscriptDocument => ({
  version: 1,
  blocks: [{ id: blockId, kind: "paragraph", runs: [{ text, marks: [] }] }],
});

test("prose, mapped anchors and dated activity commit in one snapshot", async () => {
  const { session, blockId, saves, committed } = fixture();
  const document = session.activeChapter.document;
  const id = session.addPassageNote(anchor(document, blockId, 6, 11));
  if (!id) throw new Error("Passage note was not created");
  session.editNote(id, "Why brave?", "Private reasoning");
  await session.flush();
  saves.length = 0;
  const revised = withText(blockId, "Oh, hello brave world");
  session.editDocument(revised, [
    { id, anchor: anchor(revised, blockId, 10, 15) },
  ]);
  await session.flush();
  expect(saves).toHaveLength(1);
  const [book] = saves;
  expect(book?.chapter?.document).toEqual(revised);
  expect(book?.notes).toEqual([
    expect.objectContaining({
      id,
      title: "Why brave?",
      anchor: anchor(revised, blockId, 10, 15),
    }),
  ]);
  expect(book?.activity.at(-1)).toMatchObject({ before: 3, after: 4 });
  expect(openWritingBook(committed()).kind).toBe("editable");
});

test("a failed save retains prose and anchors together, and retry commits both", async () => {
  const { session, blockId, fail, committed } = fixture();
  const id = session.addPassageNote(
    anchor(session.activeChapter.document, blockId, 6, 11),
  );
  await session.flush();
  const before = structuredClone(committed());
  fail(true);
  const revised = withText(blockId, "Hello world");
  session.editDocument(revised, [
    {
      id: id ?? "missing",
      anchor: {
        kind: "detached",
        previous: anchor(session.activeChapter.document, blockId, 6, 11),
        reason: "content-removed",
      },
    },
  ]);
  await session.flush();
  expect(session.state.status).toBe("failed");
  expect(committed()).toEqual(before);
  expect(session.state.book.chapter?.document).toEqual(revised);
  expect(session.state.book.notes[0]?.anchor.kind).toBe("detached");
  fail(false);
  await session.flush();
  expect(committed().book.chapter?.document).toEqual(revised);
  expect(committed().book.notes[0]?.anchor).toMatchObject({
    kind: "detached",
    previous: { excerpt: "brave" },
  });
});

test("detached notes keep their body and context, and reattachment preserves other notes", async () => {
  const { session, blockId } = fixture();
  const document = session.activeChapter.document;
  const kept = session.addNote();
  const first = session.addPassageNote(anchor(document, blockId, 0, 5));
  const second = session.addPassageNote(anchor(document, blockId, 6, 11));
  if (!kept || !first || !second) throw new Error("Notes were not created");
  session.editNote(second, "Brave", "Body survives");
  const revised = withText(blockId, "Hello world");
  // A document change without editor mapping never guesses a new location.
  session.editDocument(revised);
  const detached = session.state.book.notes.find((note) => note.id === second);
  expect(detached).toMatchObject({
    body: "Body survives",
    anchor: {
      kind: "detached",
      previous: {
        excerpt: "brave",
        context: { before: "Hello ", after: " world" },
      },
    },
  });
  const others = session.state.book.notes.filter((note) => note.id !== second);
  expect(session.reattachNote(second, anchor(revised, blockId, 6, 11))).toBe(
    true,
  );
  expect(session.state.book.notes.map((note) => note.id)).toEqual([
    kept,
    first,
    second,
  ]);
  expect(session.state.book.notes.filter((note) => note.id !== second)).toEqual(
    others,
  );
  expect(session.state.book.notes[2]).toMatchObject({
    body: "Body survives",
    anchor: { kind: "range", excerpt: "world" },
  });
  expect(() =>
    session.reattachNote(kept, anchor(revised, blockId, 0, 5)),
  ).toThrow("Chapter notes");
  expect(() =>
    session.reattachNote(second, anchor(document, blockId, 12, 17)),
  ).toThrow();
  expect(() =>
    session.addPassageNote({
      ...anchor(revised, blockId, 0, 5),
      to: { blockId, offset: 0 },
    }),
  ).toThrow("Select chapter text");
  await session.flush();
  expect(session.state.status).toBe("saved");
});

test("undoing a note removal never restores a stale passage location", () => {
  const { session, blockId } = fixture();
  const id = session.addPassageNote(
    anchor(session.activeChapter.document, blockId, 6, 11),
  );
  if (!id) throw new Error("Passage note was not created");
  session.removeNote(id);
  session.editDocument(withText(blockId, "Hello gentle world"));
  expect(session.undoNoteRemoval()).toBe(id);
  expect(session.state.book.notes[0]?.anchor).toMatchObject({
    kind: "detached",
    previous: { excerpt: "brave" },
  });
});

test("trash and restore keep passage notes and their anchors", async () => {
  const { session, blockId, committed } = fixture();
  const first = session.activeChapter.id;
  const id = session.addPassageNote(
    anchor(session.activeChapter.document, blockId, 6, 11),
  );
  session.changeChapters({ kind: "create", title: "Two" });
  const notes = structuredClone(session.state.book.notes);
  session.changeChapters({ kind: "remove", id: first });
  await session.flush();
  expect(openWritingBook(committed()).kind).toBe("editable");
  expect(committed().book.notes).toEqual(notes);
  session.changeChapters({ kind: "restore", id: first });
  await session.flush();
  expect(
    orderedChapters(committed().book).map((chapter) => chapter.id),
  ).toContain(first);
  expect(committed().book.notes).toEqual(notes);
  expect(notes[0]).toMatchObject({ id, anchor: { kind: "range" } });
});

test("passage notes stay out of manuscript projections and word counts", () => {
  const { session, blockId } = fixture();
  const words = countWords(session.activeChapter.document);
  const id = session.addPassageNote(
    anchor(session.activeChapter.document, blockId, 6, 11),
  );
  session.editNote(id ?? "missing", "SECRET TITLE", "SECRET BODY");
  const projection = JSON.stringify(manuscriptProjection(session.state.book));
  expect(projection).not.toMatch(/SECRET|excerpt|context|anchor|notes/);
  expect(countWords(session.activeChapter.document)).toBe(words);
  expect(session.state.book.activity).toHaveLength(1);
});

test("stored passage anchors must match their chapter text", () => {
  const { session, blockId } = fixture();
  session.addPassageNote(
    anchor(session.activeChapter.document, blockId, 6, 11),
  );
  const saved = { revision: 1, book: structuredClone(session.state.book) };
  expect(openWritingBook(saved).kind).toBe("editable");
  for (const broken of [
    { blockId: "missing", offset: 0 },
    { blockId, offset: 99 },
  ]) {
    const raw = structuredClone(saved);
    const note = raw.book.notes[0];
    if (note?.anchor.kind !== "range") throw new Error("Fixture changed");
    note.anchor.from = broken;
    expect(openWritingBook(raw)).toEqual({ kind: "recovery", raw });
  }
  const future = structuredClone(saved) as { book: { notes: unknown[] } };
  future.book.notes = [
    { ...saved.book.notes[0], anchor: { kind: "picture", blockId } },
  ];
  expect(openWritingBook(future).kind).toBe("recovery");
});

test("schema 5 books normalize to the current schema keeping preferences and chapter notes", () => {
  const { session } = fixture();
  session.addNote();
  session.updateWritingPreferences({
    ...session.state.book.writingPreferences,
    size: 24,
  });
  const legacy = {
    revision: 3,
    book: { ...structuredClone(session.state.book), schemaVersion: 5 },
  };
  // Schema 5 predates the idea board.
  Reflect.deleteProperty(legacy.book, "ideaBoard");
  Reflect.deleteProperty(legacy.book, "mindMaps");
  const original = JSON.stringify(legacy);
  const opened = openWritingBook(legacy);
  if (opened.kind !== "editable") throw new Error("Schema 5 did not open");
  expect(opened.saved.book.schemaVersion).toBe(11);
  expect(opened.saved.book.writingPreferences.size).toBe(24);
  expect(opened.saved.book.notes).toEqual(session.state.book.notes);
  expect(JSON.stringify(legacy)).toBe(original);
  // Schema 5 predates passage anchors, so it cannot contain them.
  const [note] = session.state.book.notes;
  const [block] = session.activeChapter.document.blocks;
  if (!note || !block) throw new Error("Fixture changed");
  const passage = structuredClone(legacy);
  passage.book.notes = [
    {
      ...note,
      anchor: anchor(session.activeChapter.document, block.id, 0, 5),
    },
  ];
  expect(openWritingBook(passage).kind).toBe("recovery");
});

test("full backups preserve attached and detached passage notes", async () => {
  const { session, blockId } = fixture();
  const document = session.activeChapter.document;
  session.addPassageNote(anchor(document, blockId, 0, 5));
  session.addPassageNote(anchor(document, blockId, 6, 11));
  session.editDocument(withText(blockId, "Hello world"));
  const saved = { revision: 4, book: session.state.book };
  expect(saved.book.notes.map((note) => note.anchor.kind)).toEqual([
    "range",
    "detached",
  ]);
  const snapshot = {
    active: saved,
    recovery: [
      {
        id: "00000000-0000-4000-8000-000000000012",
        createdAt: "2026-12-09T12:00:00.000Z",
        saved: structuredClone(saved),
      },
    ],
  };
  expect(await decodeBackup(await encodeBackup(snapshot))).toEqual(snapshot);
});

test("read-only sessions refuse passage commands without changing notes", () => {
  const { session, blockId } = fixture();
  const document = session.activeChapter.document;
  const id = session.addPassageNote(anchor(document, blockId, 6, 11));
  if (!id) throw new Error("Passage note was not created");
  const before = structuredClone(session.state.book);
  session.pause("Another tab took editing control.");
  expect(session.addPassageNote(anchor(document, blockId, 0, 5))).toBe(
    undefined,
  );
  expect(session.reattachNote(id, anchor(document, blockId, 0, 5))).toBe(false);
  session.editDocument(withText(blockId, "Changed while read-only"), []);
  expect(session.state.book).toEqual(before);
  expect(session.passageAnchors).toEqual([
    { id, anchor: anchor(document, blockId, 6, 11) },
  ]);
});
