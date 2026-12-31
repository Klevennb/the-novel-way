import { expect, test } from "vitest";
import {
  changeChapters,
  createWritingBook,
  orderedChapters,
  WritingSession,
  type ChapterCommand,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";
import { chapterPosition } from "../../src/features/book/chapter-position";

function setup() {
  let sequence = 0;
  const ports = {
    id: () => `id-${++sequence}`,
    now: () => "2026-12-30T12:00:00.000Z",
  };
  let book: WritingBook = createWritingBook("UTC", ports);
  const apply = (command: ChapterCommand) => {
    book = changeChapters(book, command, ports);
    return book;
  };
  const idOf = (title: string) => {
    const found = orderedChapters(book).find((item) => item.title === title);
    if (!found) throw new Error(`No chapter ${title}`);
    return found.id;
  };
  const actId = (title: string) => {
    const found = book.groups.find((group) => group.title === title);
    if (!found) throw new Error(`No act ${title}`);
    return found.id;
  };
  return { ports, apply, idOf, actId, current: () => book };
}

/** Chapter titles in order, each with its act, such as "A1 (I)". */
function outline(book: WritingBook): string[] {
  return orderedChapters(book).map((chapter) => {
    const act = book.groups.find((group) =>
      group.chapterIds.includes(chapter.id),
    );
    return act ? `${chapter.title} (${act.title})` : chapter.title;
  });
}

/** Act I holds A1 and A2, Act II holds B1 and B2; Coda is in no act. */
function threePartBook() {
  const book = setup();
  const { apply, idOf, actId } = book;
  apply({
    kind: "update",
    id: idOf("Chapter 1"),
    title: "A1",
    status: "Not started",
    wordTarget: null,
  });
  for (const title of ["A2", "B1", "B2", "Coda"])
    apply({ kind: "create", title });
  apply({ kind: "create-group", title: "I" });
  apply({ kind: "create-group", title: "II" });
  for (const title of ["A1", "A2"])
    apply({ kind: "assign-group", id: idOf(title), groupId: actId("I") });
  for (const title of ["B1", "B2"])
    apply({ kind: "assign-group", id: idOf(title), groupId: actId("II") });
  expect(outline(book.current())).toEqual([
    "A1 (I)",
    "A2 (I)",
    "B1 (II)",
    "B2 (II)",
    "Coda",
  ]);
  return book;
}

test("a new chapter goes after the current one, in its act", () => {
  const { apply, idOf, current } = threePartBook();
  apply({ kind: "create", title: "A1b", after: idOf("A1") });
  apply({ kind: "create", title: "B3", after: idOf("B2") });
  apply({ kind: "create", title: "Epilogue", after: idOf("Coda") });
  expect(outline(current())).toEqual([
    "A1 (I)",
    "A1b (I)",
    "A2 (I)",
    "B1 (II)",
    "B2 (II)",
    "B3 (II)",
    "Coda",
    "Epilogue",
  ]);
});

test("without a current chapter, or with one that is gone, a new chapter goes last", () => {
  const { apply, current } = threePartBook();
  apply({ kind: "create", title: "End" });
  apply({ kind: "create", title: "After", after: "missing" });
  expect(outline(current()).slice(-2)).toEqual(["End", "After"]);
});

test("a step across an act boundary changes the act and keeps the place", () => {
  const { apply, idOf, current } = threePartBook();
  apply({ kind: "move", id: idOf("B1"), direction: "up" });
  expect(outline(current())).toEqual([
    "A1 (I)",
    "A2 (I)",
    "B1 (I)",
    "B2 (II)",
    "Coda",
  ]);
  apply({ kind: "move", id: idOf("B1"), direction: "up" });
  expect(outline(current()).slice(0, 3)).toEqual([
    "A1 (I)",
    "B1 (I)",
    "A2 (I)",
  ]);
  // Down out of the last act, then out of every act.
  apply({ kind: "move", id: idOf("B2"), direction: "down" });
  expect(outline(current()).slice(-2)).toEqual(["B2", "Coda"]);
});

test("moving the first chapter of a later act to the top never splits an act", () => {
  const { apply, idOf, current } = threePartBook();
  for (let step = 0; step < 4; step++)
    apply({ kind: "move", id: idOf("B1"), direction: "up" });
  expect(outline(current())).toEqual([
    "B1 (I)",
    "A1 (I)",
    "A2 (I)",
    "B2 (II)",
    "Coda",
  ]);
  // At the edge of the book a further step changes nothing.
  const before = current();
  expect(apply({ kind: "move", id: idOf("B1"), direction: "up" })).toEqual(
    before,
  );
});

test("books without acts move chapters one place per step", () => {
  const { apply, idOf, current } = setup();
  apply({ kind: "create", title: "Two" });
  apply({ kind: "create", title: "Three" });
  apply({ kind: "move", id: idOf("Three"), direction: "up" });
  expect(outline(current())).toEqual(["Chapter 1", "Three", "Two"]);
});

test("a dropped chapter takes the target's place and act", () => {
  const { apply, idOf, current } = threePartBook();
  apply({ kind: "move-to", id: idOf("Coda"), targetId: idOf("A2") });
  expect(outline(current())).toEqual([
    "A1 (I)",
    "Coda (I)",
    "A2 (I)",
    "B1 (II)",
    "B2 (II)",
  ]);
  apply({ kind: "move-to", id: idOf("A1"), targetId: idOf("B2") });
  expect(outline(current())).toEqual([
    "Coda (I)",
    "A2 (I)",
    "B1 (II)",
    "B2 (II)",
    "A1 (II)",
  ]);
  const before = current();
  expect(
    apply({ kind: "move-to", id: idOf("A2"), targetId: idOf("A2") }),
  ).toEqual(before);
  expect(() =>
    apply({ kind: "move-to", id: idOf("A2"), targetId: "missing" }),
  ).toThrow("no longer available");
});

test("the new position is described in words", () => {
  const { idOf, current } = threePartBook();
  expect(chapterPosition(current(), idOf("B1"))).toBe(
    "“B1” is now chapter 3 of 5, in II.",
  );
  expect(chapterPosition(current(), idOf("Coda"))).toBe(
    "“Coda” is now chapter 5 of 5, in no act.",
  );
  expect(chapterPosition(current(), "missing")).toBeUndefined();
  const plain = setup();
  expect(chapterPosition(plain.current(), plain.idOf("Chapter 1"))).toBe(
    "“Chapter 1” is now chapter 1 of 1.",
  );
});

test("the session returns a created chapter's ID", () => {
  const { ports, current } = setup();
  const saved: SavedWritingBook = { revision: 0, book: current() };
  const session = new WritingSession(
    saved,
    {
      load: async () => saved,
      create: async () => saved,
      save: async (revision, book) => ({ revision: revision + 1, book }),
    },
    ports,
  );
  const first = session.activeChapter.id;
  const { createdId } = session.changeChapters({
    kind: "create",
    title: "Next",
    after: first,
  });
  expect(orderedChapters(session.state.book).map((c) => c.id)).toEqual([
    first,
    createdId,
  ]);
  expect(
    session.changeChapters({ kind: "move", id: first, direction: "down" }),
  ).toEqual({});
});
