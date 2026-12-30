import { describe, expect, test } from "vitest";
import {
  createWritingBook,
  isNewWritingBook,
  manuscriptProjection,
  openWritingBook,
  savedWritingBookSchema,
  validateWritingTransition,
  WritingSession,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";
import { countWords } from "../../src/features/manuscript";
import {
  createTransfer,
  decodeBackup,
  decodeTransfer,
  encodeBackup,
  encodeTransfer,
  TransferRejectedError,
} from "../../src/features/recovery";
import { readerBook } from "../../src/features/reader";
import { ideaBoard, richSnapshot } from "./transfer-fixtures";

const NOW = "2026-12-10T12:00:00.000Z";
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined)
    throw new Error("Fixture value missing");
  return value;
}

function harness() {
  let sequence = 0;
  const ports = { id: () => `id-${++sequence}`, now: () => NOW };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  let failNext = false;
  const saves: WritingBook[] = [];
  const repository = {
    load: async () => saved,
    create: async () => saved,
    save: async (revision: number, book: WritingBook) => {
      if (failNext) {
        failNext = false;
        throw new DOMException("Disk full", "QuotaExceededError");
      }
      validateWritingTransition(saved.book, book);
      saves.push(structuredClone(book));
      saved = structuredClone({ revision: revision + 1, book });
      return saved;
    },
  };
  const session = new WritingSession(saved, repository, ports);
  return {
    session,
    saves,
    saved: () => saved,
    failOnce: () => {
      failNext = true;
    },
  };
}

const create = (session: WritingSession, title: string) => {
  const { createdId } = session.changeIdeaBoard({
    kind: "create-card",
    cardKind: "idea",
    title,
    body: `${title} SECRET body`,
  });
  if (!createdId) throw new Error("No card created");
  return createdId;
};

describe("book schema with the idea board", () => {
  test("new books start with an empty board and board content is not new-book content", () => {
    const { session } = harness();
    expect(session.state.book).toMatchObject({
      schemaVersion: 12,
      ideaBoard: {
        cards: [],
        connections: [],
        cardTrash: [],
        connectionTrash: [],
      },
    });
    expect(isNewWritingBook(session.state.book)).toBe(true);
    create(session, "Idea");
    expect(isNewWritingBook(session.state.book)).toBe(false);
  });

  test("schema 8 books open with an empty board without rewriting their bytes", () => {
    const { session } = harness();
    const legacy = {
      revision: 2,
      book: { ...session.state.book, schemaVersion: 8 },
    };
    Reflect.deleteProperty(legacy.book, "ideaBoard");
    Reflect.deleteProperty(legacy.book, "mindMaps");
    const bytes = JSON.stringify(legacy);
    const opened = openWritingBook(legacy);
    expect(opened).toMatchObject({
      kind: "editable",
      saved: { book: { schemaVersion: 12, ideaBoard: { cards: [] } } },
    });
    expect(JSON.stringify(legacy)).toBe(bytes);
    // A schema 8 book cannot already hold a board, nor a schema 10 or later book lack one.
    expect(
      openWritingBook({
        ...legacy,
        book: { ...legacy.book, ideaBoard: ideaBoard("a", "b") },
      }).kind,
    ).toBe("recovery");
    expect(
      openWritingBook({
        ...legacy,
        book: { ...legacy.book, schemaVersion: 10 },
      }).kind,
    ).toBe("recovery");
    expect(
      openWritingBook({
        ...legacy,
        book: { ...legacy.book, schemaVersion: 12 },
      }).kind,
    ).toBe("recovery");
  });

  test("invalid graphs and unknown chapter links keep the stored book in recovery", async () => {
    const { snapshot } = await richSnapshot();
    const active = snapshot.active;
    expect(openWritingBook(active).kind).toBe("editable");
    const unknownChapter = structuredClone(active);
    must(unknownChapter.book.ideaBoard.cards[0]).chapterIds.push(
      "never-a-chapter",
    );
    const dangling = structuredClone(active);
    must(dangling.book.ideaBoard.connections[0]).targetId = "card-storm";
    const extraField = structuredClone(active) as unknown as {
      book: { ideaBoard: Record<string, unknown> };
    };
    extraField.book.ideaBoard.version = 2;
    for (const raw of [unknownChapter, dangling, extraField])
      expect(openWritingBook(raw)).toEqual({ kind: "recovery", raw });
  });
});

describe("board commands through the writing session", () => {
  test("board changes queue without activity, counts or reader content", async () => {
    const { session, saved } = harness();
    session.edit("Three real words");
    const activity = session.state.book.activity.length;
    const a = create(session, "Ada");
    const b = create(session, "Ben");
    session.changeIdeaBoard({
      kind: "create-connection",
      sourceId: a,
      targetId: b,
      label: "loves",
    });
    session.changeIdeaBoard({
      kind: "link-chapter",
      cardId: a,
      chapterId: session.activeChapter.id,
    });
    expect(session.state.status).toBe("unsaved");
    expect(session.state.book.activity).toHaveLength(activity);
    expect(countWords(session.activeChapter.document)).toBe(3);
    const projection = manuscriptProjection(session.state.book);
    expect(JSON.stringify(projection)).not.toMatch(
      /SECRET|Ada|loves|ideaBoard/,
    );
    expect(JSON.stringify(readerBook(session.state.book))).not.toMatch(
      /SECRET|Ada|loves/,
    );
    await session.flush();
    expect(saved().book.ideaBoard.cards.map((card) => card.title)).toEqual([
      "Ada",
      "Ben",
    ]);
    expect(session.state.status).toBe("saved");
  });

  test("no-op and refused commands queue nothing", () => {
    const { session } = harness();
    const a = create(session, "Ada");
    const queued = JSON.stringify(session.state);
    expect(
      session.changeIdeaBoard({ kind: "reorder-card", id: a, direction: "up" }),
    ).toEqual({ createdId: undefined });
    expect(() =>
      session.changeIdeaBoard({
        kind: "link-chapter",
        cardId: a,
        chapterId: "unknown",
      }),
    ).toThrow(/in the manuscript/);
    expect(JSON.stringify(session.state)).toBe(queued);
  });

  test("chapter reorder, removal and restoration never rewrite card links", async () => {
    const { session, saved } = harness();
    const first = session.activeChapter.id;
    session.changeChapters({ kind: "create", title: "Second" });
    const second = must(session.state.book.remainingChapters[0]).id;
    const a = create(session, "Ada");
    session.changeIdeaBoard({
      kind: "link-chapter",
      cardId: a,
      chapterId: second,
    });
    session.changeIdeaBoard({
      kind: "link-chapter",
      cardId: a,
      chapterId: first,
    });
    session.changeChapters({ kind: "move", id: second, direction: "up" });
    session.changeChapters({ kind: "remove", id: second });
    expect(session.state.book.ideaBoard.cards[0]?.chapterIds).toEqual([
      second,
      first,
    ]);
    expect(() =>
      session.changeIdeaBoard({
        kind: "link-chapter",
        cardId: a,
        chapterId: second,
      }),
    ).not.toThrow();
    session.changeChapters({ kind: "restore", id: second });
    await session.flush();
    expect(saved().book.ideaBoard.cards[0]?.chapterIds).toEqual([
      second,
      first,
    ]);
  });

  test("interleaved prose and board edits commit in order without overwriting each other", async () => {
    const { session, saved, saves } = harness();
    session.edit("First");
    const a = create(session, "Ada");
    session.edit("First and second");
    session.changeIdeaBoard({
      kind: "move-card",
      id: a,
      position: { x: 900, y: 700 },
    });
    await session.flush();
    expect(saves).toHaveLength(4);
    expect(saved().book.ideaBoard.cards[0]?.position).toEqual({
      x: 900,
      y: 700,
    });
    expect(countWords(must(saved().book.chapter).document)).toBe(3);
  });

  test("a failed save keeps the board, and retry saves the newest board", async () => {
    const { session, saved, failOnce } = harness();
    const a = create(session, "Ada");
    failOnce();
    await session.flush();
    expect(session.state).toMatchObject({
      status: "failed",
      error: expect.stringContaining("Free up space"),
    });
    expect(session.state.book.ideaBoard.cards).toHaveLength(1);
    session.changeIdeaBoard({
      kind: "edit-card",
      id: a,
      cardKind: "scene",
      title: "Ada later",
      body: "",
    });
    session.changeIdeaBoard({ kind: "remove-card", id: a });
    expect(
      JSON.parse(session.recoveryDownload()).book.ideaBoard.cardTrash[0].card
        .title,
    ).toBe("Ada later");
    await session.flush();
    expect(saved().book.ideaBoard).toMatchObject({
      cards: [],
      cardTrash: [{ card: { title: "Ada later" } }],
    });
    expect(saved().revision).toBe(3);
  });

  test("read-only and conflicted sessions refuse board commands", () => {
    const { session } = harness();
    session.pause("Another tab owns editing.");
    expect(() => create(session, "Ada")).toThrow(/Take editing control/);
    expect(session.state.book.ideaBoard.cards).toEqual([]);
  });
});

describe("committed snapshot preservation", () => {
  test("direct saves cannot drop board entities or change trash", async () => {
    const { snapshot } = await richSnapshot();
    const current = snapshot.active.book;
    const dropped = structuredClone(current);
    dropped.ideaBoard.cardTrash = [];
    dropped.ideaBoard.connectionTrash =
      dropped.ideaBoard.connectionTrash.filter(
        (item) => item.reason === "explicit",
      );
    expect(() => validateWritingTransition(current, dropped)).toThrow(
      /preserved in recoverable trash/,
    );
    const rewritten = structuredClone(current);
    must(rewritten.ideaBoard.connectionTrash[0]).removedAt =
      "2027-01-01T00:00:00.000Z";
    expect(() => validateWritingTransition(current, rewritten)).toThrow(
      /trash cannot change/,
    );
    expect(() =>
      validateWritingTransition(current, structuredClone(current)),
    ).not.toThrow();
  });
});

describe("backups and transfers", () => {
  test("full backups carry the active and retained boards and reject invalid graphs", async () => {
    const { snapshot } = await richSnapshot();
    const decoded = await decodeBackup(await encodeBackup(snapshot));
    expect(decoded.active.book.ideaBoard).toEqual(
      snapshot.active.book.ideaBoard,
    );
    expect(decoded.recovery[0]?.saved.book.ideaBoard).toEqual(
      ideaBoard("book-ch1", "book-cut"),
    );
    const broken = structuredClone(snapshot);
    must(
      must(broken.recovery[0]).saved.book.ideaBoard.connections[0],
    ).sourceId = "missing";
    await expect(encodeBackup(broken)).rejects.toThrow();
  });

  test("current-schema transfers round trip the whole board; schema 8 transfers gain an empty one", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = createTransfer(snapshot, NOW);
    expect(transfer.schemaVersion).toBe(12);
    const decoded = decodeTransfer(encodeTransfer(transfer));
    expect(decoded.active.book.ideaBoard).toEqual(
      snapshot.active.book.ideaBoard,
    );
    expect(decoded.recovery[0]?.saved.book.ideaBoard.cards).toHaveLength(2);
    const older = JSON.parse(JSON.stringify(transfer));
    older.schemaVersion = 8;
    older.active.book.schemaVersion = 8;
    delete older.active.book.ideaBoard;
    delete older.active.book.mindMaps;
    const imported = decodeTransfer(
      new TextEncoder().encode(JSON.stringify(older)),
    );
    expect(imported.active.book.ideaBoard.cards).toEqual([]);
    expect(imported.active.book.title).toBe(transfer.active.book.title);
  });

  test("a transfer header must match its raw book schema", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = JSON.parse(JSON.stringify(createTransfer(snapshot, NOW)));
    const mismatched = structuredClone(transfer);
    mismatched.active.book.schemaVersion = 8;
    delete mismatched.active.book.ideaBoard;
    delete mismatched.active.book.mindMaps;
    const attempt = () =>
      decodeTransfer(new TextEncoder().encode(JSON.stringify(mismatched)));
    expect(attempt).toThrow(TransferRejectedError);
    expect(attempt).toThrow(/not supported/);
    const invalid = structuredClone(transfer);
    invalid.active.book.ideaBoard.cards[0].chapterIds = ["unknown"];
    expect(() =>
      decodeTransfer(new TextEncoder().encode(JSON.stringify(invalid))),
    ).toThrow(/inconsistent/);
  });

  test("validated boards survive repeated normalization unchanged", async () => {
    const { snapshot } = await richSnapshot();
    const once = savedWritingBookSchema.parse(snapshot.active);
    expect(JSON.stringify(savedWritingBookSchema.parse(once))).toBe(
      JSON.stringify(once),
    );
  });
});
