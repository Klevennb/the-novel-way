import { openEditor } from "../../src/features/manuscript";
import { expect, test } from "vitest";
import {
  createWritingBook,
  WritingSession,
  openWritingBook,
  manuscriptProjection,
  type SavedWritingBook,
  type WritingRepository,
} from "../../src/features/book";

test("formatted edits preserve identities and dated activity through save and reopen", async () => {
  let id = 0;
  const ports = {
    id: () => `id-${++id}`,
    now: () => "2026-12-05T12:00:00.000Z",
  };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  const repository: WritingRepository = {
    load: async () => saved,
    create: async (book) => ({ revision: 0, book }),
    save: async (revision, book) =>
      (saved = structuredClone({ revision: revision + 1, book })),
  };
  const session = new WritingSession(saved, repository, ports);
  session.edit("Exact café words");
  const document = session.activeChapter.document;
  const block = document.blocks[0];
  if (!block || !("runs" in block)) throw new Error("Missing prose");
  document.blocks[0] = {
    id: block.id,
    kind: "heading",
    level: 1,
    runs: [{ text: "Exact café words", marks: ["bold", "italic"] }],
  };
  session.editDocument(document);
  await session.flush();
  expect(openWritingBook(await repository.load()).kind).toBe("editable");
  const reopened = new WritingSession(saved, repository, ports);
  expect(reopened.activeChapter.document).toEqual(document);
  expect(
    reopened.state.book.activity.map(({ before, after, date }) => ({
      before,
      after,
      date,
    })),
  ).toEqual([
    { before: 0, after: 3, date: "2026-12-05" },
    { before: 3, after: 3, date: "2026-12-05" },
  ]);
  expect(() => reopened.edit("replacement")).toThrow("formatted");
  expect(() => reopened.editDocument({ version: 99, blocks: [] })).toThrow();
  expect(reopened.activeChapter.document).toEqual(document);
});

test("writing preferences are validated, persisted and excluded from manuscript projections", async () => {
  let id = 0;
  const ports = {
    id: () => `id-${++id}`,
    now: () => "2026-12-05T12:00:00.000Z",
  };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  const repository: WritingRepository = {
    load: async () => saved,
    create: async (book) => ({ revision: 0, book }),
    save: async (revision, book) =>
      (saved = structuredClone({ revision: revision + 1, book })),
  };
  const session = new WritingSession(saved, repository, ports);
  session.edit("Preserved exact text");
  const before = session.activeChapter.document;
  const activity = session.state.book.activity;
  const preferences = {
    font: "sans",
    size: 22,
    lineHeight: 2,
    margin: 24,
    indentation: 2,
    paragraphSpacing: 1.5,
  };
  session.updateWritingPreferences(preferences);
  expect(session.activeChapter.document).toEqual(before);
  expect(session.state.book.activity).toEqual(activity);
  expect(manuscriptProjection(session.state.book)).not.toHaveProperty(
    "writingPreferences",
  );
  expect(manuscriptProjection(session.state.book)).not.toHaveProperty(
    "ideaBoard",
    "mindMaps",
  );
  await session.flush();
  expect(
    new WritingSession(saved, repository, ports).state.book.writingPreferences,
  ).toEqual(preferences);
  expect(() =>
    session.updateWritingPreferences({ ...preferences, size: -1 }),
  ).toThrow();
  expect(session.state.book.writingPreferences).toEqual(preferences);
  const legacy = structuredClone(saved) as unknown as {
    book: Record<string, unknown>;
  };
  legacy.book.schemaVersion = 4;
  delete legacy.book.writingPreferences;
  delete legacy.book.ideaBoard;
  delete legacy.book.mindMaps;
  expect(openWritingBook(legacy)).toMatchObject({
    kind: "editable",
    saved: { book: { schemaVersion: 11, writingPreferences: { size: 18 } } },
  });
});

test("editor formatting and history preserve canonical identity and respect read-only controls", () => {
  const opened = openEditor({
    version: 1,
    blocks: [{ id: "prose", kind: "paragraph", runs: [] }],
  });
  if (opened.kind !== "editable") throw new Error(opened.reason);
  const editor = opened.session;
  editor.format("heading", 3);
  expect(editor.read().document.blocks).toEqual([
    { id: "prose", kind: "heading", level: 3, runs: [] },
  ]);
  editor.format("bold");
  editor.apply({
    kind: "insert",
    at: { blockId: "prose", offset: 0 },
    text: "Exact words",
  });
  expect(editor.read().document.blocks).toMatchObject([
    { id: "prose", runs: [{ text: "Exact words", marks: ["bold"] }] },
  ]);
  expect(editor.undo()).toBe(true);
  expect(editor.read().document.blocks).toMatchObject([{ runs: [] }]);
  expect(editor.redo()).toBe(true);
  const before = editor.read();
  editor.setEditable(false);
  editor.format("quotation");
  editor.paste({
    version: 1,
    blocks: [
      {
        id: "incoming",
        kind: "paragraph",
        runs: [{ text: "Discard", marks: [] }],
      },
    ],
  });
  expect(editor.undo()).toBe(false);
  expect(editor.redo()).toBe(false);
  expect(editor.read()).toEqual(before);
});
