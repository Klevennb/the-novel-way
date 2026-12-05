import { expect, test } from "vitest";
import {
  createWritingBook,
  openWritingBook,
  WritingSession,
  type WritingRepository,
  type SavedWritingBook,
} from "../../src/features/book";
import { countWords } from "../../src/features/manuscript/content";

function fixture() {
  let sequence = 0;
  const ports = {
    id: () => `note-test-${++sequence}`,
    now: () => "2026-12-04T12:00:00.000Z",
  };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  const repository: WritingRepository = {
    load: async () => structuredClone(saved),
    create: async (book) => (saved = { revision: 0, book }),
    save: async (revision, book) => {
      if (revision !== saved.revision) throw new Error("Revision conflict");
      return (saved = structuredClone({ revision: revision + 1, book }));
    },
  };
  return { saved, ports, repository };
}

test("notes retain identities and text across editing and reopening without manuscript growth", async () => {
  const { saved, ports, repository } = fixture();
  const session = new WritingSession(saved, repository, ports);
  session.edit("Only three words");
  await session.flush();
  const activity = session.state.book.activity;
  const id = session.addNote();
  if (!id) throw new Error("Note was not created");
  session.editNote(id, "Private title", "Private body — café 星\nSecond line");
  await session.flush();
  const opened = openWritingBook(await repository.load());
  if (opened.kind !== "editable") throw new Error("Book did not reopen");
  const reopened = new WritingSession(opened.saved, repository, ports);
  expect(reopened.state.book.notes).toEqual([
    {
      id,
      chapterId: saved.book.chapter?.id ?? "missing",
      title: "Private title",
      body: "Private body — café 星\nSecond line",
      anchor: { kind: "chapter" },
    },
  ]);
  expect(reopened.state.book.activity).toEqual(activity);
  expect(countWords(reopened.activeChapter.document)).toBe(3);
});

test("read-only and conflicted sessions cannot change notes, and unknown identities cannot delete content", async () => {
  const { saved, ports, repository } = fixture();
  const session = new WritingSession(saved, repository, ports);
  const id = session.addNote();
  if (!id) throw new Error("Missing note");
  session.editNote(id, "", "Keep this");
  await session.flush();
  const before = session.state;
  session.editNote(id, "", "Keep this");
  expect(session.state).toEqual(before);
  expect(() => session.editNote("missing", "", "wrong")).toThrow(
    "no longer available",
  );
  expect(() => session.removeNote("missing")).toThrow("no longer available");
  session.observe({ revision: 2, book: before.book }, false);
  session.addNote();
  session.editNote(id, "wrong", "wrong");
  session.removeNote(id);
  session.undoNoteRemoval();
  expect(session.state.book).toEqual(before.book);
  expect(session.canUndoNoteRemoval).toBe(false);
  const duplicate = new WritingSession(
    { revision: 2, book: before.book },
    repository,
    { ...ports, id: () => id },
  );
  expect(() => duplicate.addNote()).toThrow("already exists");
});

test("a note edit during an in-flight prose save cannot be replaced by the older snapshot", async () => {
  const { saved, ports, repository } = fixture();
  let release = () => {};
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const session = new WritingSession(
    saved,
    {
      ...repository,
      save: async (revision, book) => {
        await blocked;
        return repository.save(revision, book);
      },
    },
    ports,
  );
  session.edit("A manuscript");
  const pending = session.flush();
  const id = session.addNote();
  if (!id) throw new Error("Missing note");
  session.editNote(id, "", "Newest private text");
  expect(session.state.status).toBe("saving");
  release();
  await pending;
  const opened = openWritingBook(await repository.load());
  if (opened.kind !== "editable") throw new Error("Book did not reopen");
  expect(opened.saved.book.notes[0]?.body).toBe("Newest private text");
  expect(opened.saved.book.activity).toHaveLength(1);
});

test("failed note saves retain the latest draft and removable notes can be restored with their identities", async () => {
  const { saved, ports, repository } = fixture();
  let fail = true;
  const session = new WritingSession(
    saved,
    {
      ...repository,
      save: async (revision, book) => {
        if (fail) throw new Error("Storage full");
        return repository.save(revision, book);
      },
    },
    ports,
  );
  const id = session.addNote();
  if (!id) throw new Error("Missing note");
  session.editNote(id, "", "Keep my private draft");
  await session.flush();
  session.editNote(id, "", "Keep my newest private draft");
  expect(session.state.status).toBe("failed");
  expect(JSON.parse(session.recoveryDownload()).book.notes[0].body).toBe(
    "Keep my newest private draft",
  );
  fail = false;
  await session.flush();
  session.removeNote(id);
  expect(session.state.book.notes).toEqual([]);
  expect(session.undoNoteRemoval()).toBe(id);
  await session.flush();
  const opened = openWritingBook(await repository.load());
  if (opened.kind !== "editable") throw new Error("Book did not reopen");
  expect(opened.saved.book.notes).toEqual([
    {
      id,
      chapterId: saved.book.chapter?.id ?? "missing",
      title: "",
      body: "Keep my newest private draft",
      anchor: { kind: "chapter" },
    },
  ]);
});
