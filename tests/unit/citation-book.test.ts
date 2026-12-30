import { describe, expect, test } from "vitest";
import {
  bookCitations,
  createWritingBook,
  isNewWritingBook,
  manuscriptProjection,
  openWritingBook,
  validateWritingTransition,
  withCitations,
  withCover,
  WritingSession,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";
import type { CitationFields } from "../../src/features/citations/content";
import {
  createTransfer,
  decodeBackup,
  decodeTransfer,
  encodeBackup,
  encodeTransfer,
  storageUpgradeState,
  transferHistory,
} from "../../src/features/recovery";
import { readerBook } from "../../src/features/reader";
import { NOW, richSnapshot } from "./transfer-fixtures";

const ASSET = "0f1e2d3c-4b5a-4968-8776-0000000000aa";
const source = (overrides: Partial<CitationFields> = {}): CitationFields => ({
  kind: "website",
  title: "Tide tables SECRET",
  creators: "Harbour Office",
  publication: "Harbour Office",
  published: "2026",
  url: "https://tides.example/table",
  details: "",
  ...overrides,
});
const cited = (book: WritingBook, title = "Tide tables") =>
  withCitations(book, [{ id: "citation-fixed", ...source({ title }) }]);

function harness() {
  let sequence = 0;
  const ports = { id: () => `id-${++sequence}`, now: () => NOW };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  let failNext = false;
  const repository = {
    load: async () => saved,
    create: async () => saved,
    save: async (revision: number, book: WritingBook) => {
      if (failNext) {
        failNext = false;
        throw new DOMException("Disk full", "QuotaExceededError");
      }
      validateWritingTransition(saved.book, book);
      saved = structuredClone({ revision: revision + 1, book });
      return saved;
    },
  };
  const session = new WritingSession(saved, repository, ports);
  const add = (title: string) => {
    const { createdId } = session.changeCitations({
      kind: "add",
      fields: source({ title }),
    });
    if (!createdId) throw new Error("No citation created");
    return createdId;
  };
  return {
    session,
    add,
    saved: () => saved,
    failOnce: () => {
      failNext = true;
    },
  };
}

describe("book schema with citations", () => {
  test("the schema follows the collection and keeps every key in place", () => {
    const { session } = harness();
    const book = session.state.book;
    expect(book.schemaVersion).toBe(12);
    expect(bookCitations(book)).toEqual([]);
    const withSource = cited(book);
    expect(withSource.schemaVersion).toBe(14);
    expect(isNewWritingBook(withSource)).toBe(false);
    const keys = Object.keys(book);
    expect(Object.keys(withSource)).toEqual([...keys, "citations"]);
    expect(withCitations(withSource, [])).toEqual(book);
    expect(Object.keys(withCitations(withSource, []))).toEqual(keys);
    // Covers and citations combine; removing either keeps the other.
    const covered = withCover(withSource, ASSET);
    expect(covered).toMatchObject({
      schemaVersion: 14,
      cover: { assetId: ASSET },
    });
    expect(withCitations(covered, [])).toMatchObject({
      schemaVersion: 13,
      cover: { assetId: ASSET },
    });
    expect(withCover(covered, null)).toEqual(withSource);
    expect(cited(withCover(book, ASSET)).schemaVersion).toBe(14);
    for (const variant of [withSource, covered])
      expect(openWritingBook({ revision: 1, book: variant })).toMatchObject({
        kind: "editable",
        saved: { book: variant },
      });
  });

  test("older books open with an empty collection and need no upgrade", async () => {
    const { session } = harness();
    for (const book of [
      session.state.book,
      withCover(session.state.book, ASSET),
    ]) {
      const raw = { revision: 4, book };
      const bytes = JSON.stringify(raw);
      const opened = openWritingBook(raw);
      if (opened.kind !== "editable") throw new Error("Expected editable");
      expect(bookCitations(opened.saved.book)).toEqual([]);
      expect(storageUpgradeState(raw)).toBe("current");
      expect(JSON.stringify(raw)).toBe(bytes);
    }
    const { snapshot } = await richSnapshot();
    expect(storageUpgradeState(snapshot.active)).toBe("current");
  });

  test("malformed citation records keep the stored book in recovery, unchanged", () => {
    const { session } = harness();
    const book = cited(session.state.book);
    const valid = { revision: 2, book };
    const citation = book.citations?.[0];
    const variants: unknown[] = [
      { ...valid, book: { ...book, citations: [] } },
      { ...valid, book: { ...book, schemaVersion: 13 } },
      { ...valid, book: { ...book, schemaVersion: 12 } },
      { ...valid, book: { ...book, citations: [citation, citation] } },
      {
        ...valid,
        book: { ...book, citations: [{ ...citation, url: "javascript:x" }] },
      },
      {
        ...valid,
        book: { ...book, citations: [{ ...citation, note: "extra" }] },
      },
      {
        ...valid,
        book: { ...book, citations: [{ ...citation, title: " T" }] },
      },
    ];
    for (const raw of variants) {
      const bytes = JSON.stringify(raw);
      expect(openWritingBook(raw)).toEqual({ kind: "recovery", raw });
      expect(JSON.stringify(raw)).toBe(bytes);
    }
  });
});

describe("citation commands through the writing session", () => {
  test("changes queue without activity, word counts or reader content", async () => {
    const { session, saved, add } = harness();
    session.edit("Three real words");
    const before = structuredClone(session.state.book);
    const id = add("Tide tables SECRET");
    session.changeCitations({
      kind: "edit",
      id,
      fields: source({ title: "Tide tables SECRET revised" }),
    });
    const book = session.state.book;
    expect(book.activity).toEqual(before.activity);
    expect(manuscriptProjection(book)).toEqual(manuscriptProjection(before));
    expect(JSON.stringify(readerBook(book))).not.toMatch(/SECRET|tides/);
    await session.flush();
    expect(saved().book.citations).toMatchObject([
      { id, title: "Tide tables SECRET revised" },
    ]);
    expect(saved().book.activity).toEqual(before.activity);
    expect(session.state.status).toBe("saved");
  });

  test("deleting and undoing keeps the same identity and returns to schema 12 when empty", async () => {
    const { session, saved, add } = harness();
    const first = add("First");
    add("Second");
    const { removed } = session.changeCitations({ kind: "remove", id: first });
    if (!removed) throw new Error("Nothing removed");
    expect(removed.index).toBe(0);
    session.changeCitations({ kind: "restore", ...removed });
    expect(bookCitations(session.state.book).map((item) => item.id)).toEqual([
      first,
      expect.any(String),
    ]);
    for (const citation of bookCitations(session.state.book))
      session.changeCitations({ kind: "remove", id: citation.id });
    await session.flush();
    expect(saved().book.schemaVersion).toBe(12);
    expect("citations" in saved().book).toBe(false);
  });

  test("refused and no-op commands queue nothing", () => {
    const { session, add } = harness();
    const id = add("Only");
    const queued = JSON.stringify(session.state);
    expect(
      session.changeCitations({
        kind: "edit",
        id,
        fields: source({ title: "Only" }),
      }),
    ).toEqual({ createdId: undefined, removed: undefined });
    expect(() =>
      session.changeCitations({
        kind: "edit",
        id,
        fields: source({ url: "not a link" }),
      }),
    ).toThrow(/web address/);
    expect(JSON.stringify(session.state)).toBe(queued);
  });

  test("a failed save keeps citations, and retry saves the newest collection", async () => {
    const { session, saved, add, failOnce } = harness();
    const id = add("Draft source");
    failOnce();
    await session.flush();
    expect(session.state).toMatchObject({
      status: "failed",
      error: expect.stringContaining("Free up space"),
    });
    session.changeCitations({
      kind: "edit",
      id,
      fields: source({ title: "Kept source" }),
    });
    expect(JSON.parse(session.recoveryDownload()).book.citations[0].title).toBe(
      "Kept source",
    );
    await session.flush();
    expect(saved().book.citations?.[0]).toMatchObject({
      id,
      title: "Kept source",
    });
    expect(session.state.status).toBe("saved");
  });

  test("read-only and conflicted sessions refuse citation commands", () => {
    const { session, add } = harness();
    session.pause("Another tab owns editing.");
    expect(() => add("Blocked")).toThrow(/Take editing control/);
    expect(bookCitations(session.state.book)).toEqual([]);
  });
});

describe("backups, transfers and retained copies", () => {
  test("full backups carry citations in the active book and retained copies", async () => {
    const { snapshot } = await richSnapshot();
    snapshot.active.book = cited(snapshot.active.book, "Active source");
    const retained = snapshot.recovery[0];
    if (!retained) throw new Error("Missing history");
    retained.saved.book = cited(retained.saved.book, "Retained source");
    const decoded = await decodeBackup(await encodeBackup(snapshot));
    expect(decoded).toEqual(snapshot);
    expect(decoded.recovery[0]?.saved.book.citations?.[0]?.title).toBe(
      "Retained source",
    );
  });

  test("transfers round trip citations and recognize retained copies already held", async () => {
    const { snapshot } = await richSnapshot();
    snapshot.active.book = cited(snapshot.active.book, "Active source");
    const retained = snapshot.recovery[0];
    if (!retained) throw new Error("Missing history");
    retained.saved.book = cited(retained.saved.book, "Retained source");
    const transfer = decodeTransfer(
      encodeTransfer(createTransfer(snapshot, NOW)),
    );
    expect(transfer.schemaVersion).toBe(14);
    expect(transfer.active.book.citations).toEqual(
      snapshot.active.book.citations,
    );
    expect(transferHistory(transfer.recovery, snapshot.recovery)).toEqual([]);
    const broken = JSON.parse(JSON.stringify(transfer));
    broken.active.book.citations[0].url = "ftp://files.example";
    expect(() =>
      decodeTransfer(new TextEncoder().encode(JSON.stringify(broken))),
    ).toThrow();
  });

  test("an earlier transfer without citations still imports", async () => {
    const { snapshot } = await richSnapshot();
    const transfer = decodeTransfer(
      encodeTransfer(createTransfer(snapshot, NOW)),
    );
    expect(transfer.schemaVersion).toBe(12);
    expect(bookCitations(transfer.active.book)).toEqual([]);
    expect(transfer.active.book.title).toBe(snapshot.active.book.title);
  });
});
