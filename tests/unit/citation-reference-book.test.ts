import { describe, expect, test } from "vitest";
import {
  bookCitations,
  createWritingBook,
  openWritingBook,
  orderedChapters,
  savedWritingBookSchema,
  validateWritingTransition,
  withCitations,
  WritingSession,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";
import type { CitationFields } from "../../src/features/citations/content";
import type { ManuscriptDocument } from "../../src/features/manuscript";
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

type Runs = Extract<
  ManuscriptDocument["blocks"][number],
  { runs: unknown }
>["runs"];
const text = (value: string) => ({ text: value, marks: [] });
const cite = (id: string, citationId: string) => ({
  kind: "citation" as const,
  id,
  citationId,
});
const source = (title: string): CitationFields => ({
  kind: "book",
  title,
  creators: "Harbour Office",
  publication: "",
  published: "1931",
  url: "",
  details: "",
});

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
        throw new Error("Disk full");
      }
      // As the browser repository does, compare validated snapshots.
      const next = savedWritingBookSchema.parse({
        revision: revision + 1,
        book,
      });
      validateWritingTransition(
        savedWritingBookSchema.parse(saved).book,
        next.book,
      );
      saved = structuredClone(next);
      return saved;
    },
  };
  const session = new WritingSession(saved, repository, ports);
  const add = (title: string) => {
    const { createdId } = session.changeCitations({
      kind: "add",
      fields: source(title),
    });
    if (!createdId) throw new Error("No citation created");
    return createdId;
  };
  /** Replace the selected chapter's text with one paragraph of runs. */
  const write = (runs: Runs) => {
    const block = session.activeChapter.document.blocks[0];
    if (!block) throw new Error("No block");
    session.editDocument({
      version: runs.some((run) => "kind" in run) ? 3 : 1,
      blocks: [{ id: block.id, kind: "paragraph", runs }],
    });
  };
  /** A second chapter, selected, whose title tells it apart. */
  const chapter = (title: string) => {
    session.changeChapters({ kind: "create", title });
    const created = orderedChapters(session.state.book).at(-1);
    if (!created) throw new Error("No chapter");
    session.selectChapter(created.id);
    return created.id;
  };
  return {
    session,
    saved: () => saved,
    add,
    write,
    chapter,
    failOnce: () => {
      failNext = true;
    },
  };
}

const runsOf = (book: WritingBook, chapterId: string) => {
  const block = orderedChapters(book).find((item) => item.id === chapterId)
    ?.document.blocks[0];
  return block && "runs" in block ? block.runs : undefined;
};

describe("citation references in a book", () => {
  test("one citation cited across chapters is edited once, everywhere, with no word growth", async () => {
    const { session, saved, add, write, chapter } = harness();
    const first = session.activeChapter.id;
    write([text("Three real words")]);
    const tables = add("Tide tables");
    write([text("Three real"), cite("r1", tables), text(" words")]);
    const second = chapter("Second");
    write([text("Gulls"), cite("r2", tables)]);
    session.changeCitations({
      kind: "edit",
      id: tables,
      fields: source("Tide tables, revised"),
    });
    await session.flush();
    const book = saved().book;
    expect(runsOf(book, first)?.[1]).toEqual(cite("r1", tables));
    expect(runsOf(book, second)?.[1]).toEqual(cite("r2", tables));
    expect(bookCitations(book).map((item) => item.title)).toEqual([
      "Tide tables, revised",
    ]);
    const writing = book.activity.filter((entry) => entry.chapterId === first);
    expect(writing.at(-1)?.after).toBe(3);
    expect(writing.slice(1).every((entry) => entry.after === 3)).toBe(true);
    // Readers see the current details wherever the source is cited.
    const reader = JSON.stringify(readerBook(book));
    expect(reader).toContain("Tide tables, revised");
    expect(reader).not.toContain('"Tide tables"');
  });

  test("deleting a cited citation is refused, naming active and trashed chapters", () => {
    const { session, add, write, chapter } = harness();
    const tables = add("Tide tables");
    write([text("Kept"), cite("r1", tables)]);
    const second = chapter("Harbour notes");
    write([text("Also"), cite("r2", tables)]);
    const third = chapter("Old draft");
    write([text("Trashed"), cite("r3", tables)]);
    session.changeChapters({ kind: "remove", id: third });
    const before = JSON.stringify(session.state.book);
    expect(() =>
      session.changeCitations({ kind: "remove", id: tables }),
    ).toThrow(
      "“Tide tables” is still cited in “Chapter 1”, “Harbour notes” and “Old draft” (in the trash). Remove those citation references, then delete it. Nothing was changed.",
    );
    expect(JSON.stringify(session.state.book)).toBe(before);
    // Once no chapter cites it, the citation can be deleted.
    session.changeChapters({ kind: "restore", id: third });
    for (const id of [third, second, session.state.book.chapter?.id ?? ""]) {
      session.selectChapter(id);
      write([text("Uncited")]);
    }
    session.changeCitations({ kind: "remove", id: tables });
    expect(bookCitations(session.state.book)).toEqual([]);
  });

  test("reordering, trash and restoration keep every link", async () => {
    const { session, saved, add, write, chapter } = harness();
    const tables = add("Tide tables");
    const first = session.activeChapter.id;
    write([text("First"), cite("r1", tables)]);
    const second = chapter("Second");
    write([text("Second"), cite("r2", tables)]);
    session.changeChapters({ kind: "move", id: second, direction: "up" });
    session.changeChapters({ kind: "remove", id: first });
    expect(
      session.state.book.trash[0]?.chapter.document.blocks[0],
    ).toMatchObject({ runs: [text("First"), cite("r1", tables)] });
    session.changeChapters({ kind: "restore", id: first });
    await session.flush();
    expect(orderedChapters(saved().book).map((item) => item.id)).toContain(
      first,
    );
    expect(runsOf(saved().book, first)).toEqual([
      text("First"),
      cite("r1", tables),
    ]);
    expect(runsOf(saved().book, second)).toEqual([
      text("Second"),
      cite("r2", tables),
    ]);
  });

  test("a failed save keeps the reference, and retry saves it", async () => {
    const { session, saved, add, write, failOnce } = harness();
    const tables = add("Tide tables");
    write([text("Kept"), cite("r1", tables)]);
    failOnce();
    await session.flush();
    expect(session.state.status).toBe("failed");
    expect(
      JSON.parse(session.recoveryDownload()).book.chapter.document.blocks[0]
        .runs[1],
    ).toEqual(cite("r1", tables));
    await session.flush();
    expect(saved().book.chapter?.document.version).toBe(3);
  });

  test("recovering a chapter brings back citations deleted since, keeping current details", () => {
    const { session, add, write } = harness();
    const tables = add("Tide tables");
    const atlas = add("Coastal atlas");
    const chapterId = session.activeChapter.id;
    write([text("Cited"), cite("r1", tables), cite("r2", atlas)]);
    const point = structuredClone(session.state.book);
    write([text("Rewritten")]);
    session.changeCitations({ kind: "remove", id: tables });
    session.changeCitations({
      kind: "edit",
      id: atlas,
      fields: source("Coastal atlas, second edition"),
    });
    session.recoverChapter(point, chapterId);
    expect(runsOf(session.state.book, chapterId)).toEqual([
      text("Cited"),
      cite("r1", tables),
      cite("r2", atlas),
    ]);
    expect(
      bookCitations(session.state.book).map(({ id, title }) => [id, title]),
    ).toEqual([
      [atlas, "Coastal atlas, second edition"],
      [tables, "Tide tables"],
    ]);
  });

  test("an unresolved reference stays editable and is never dropped or redirected", async () => {
    const { session, saved, write } = harness();
    write([text("Orphan"), cite("r1", "missing-citation")]);
    await session.flush();
    const raw = structuredClone(saved());
    expect(openWritingBook(raw)).toMatchObject({ kind: "editable" });
    expect(runsOf(saved().book, session.activeChapter.id)).toEqual([
      text("Orphan"),
      cite("r1", "missing-citation"),
    ]);
    expect(storageUpgradeState(raw)).toBe("current");
  });

  test("malformed references keep the stored book in recovery, unchanged", async () => {
    const { session, saved, add, write } = harness();
    write([text("Cited"), cite("r1", add("Tide tables"))]);
    await session.flush();
    const book = saved().book;
    const chapter = book.chapter;
    if (!chapter) throw new Error("No chapter");
    for (const document of [
      { ...chapter.document, version: 2 },
      {
        ...chapter.document,
        blocks: [
          {
            id: "p",
            kind: "paragraph",
            runs: [{ kind: "citation", id: "r1", citationId: "" }],
          },
        ],
      },
    ]) {
      const raw = {
        revision: 2,
        book: { ...book, chapter: { ...chapter, document } },
      };
      const bytes = JSON.stringify(raw);
      expect(openWritingBook(raw)).toEqual({ kind: "recovery", raw });
      expect(JSON.stringify(raw)).toBe(bytes);
    }
  });
});

/** A book whose first text block cites a citation the book keeps. */
function citing(book: WritingBook, referenceId: string): WritingBook {
  const chapter = orderedChapters(book)[0];
  if (!chapter) throw new Error("No chapter");
  const target = chapter.document.blocks.findIndex((block) => "runs" in block);
  const document: ManuscriptDocument = {
    version: 3,
    blocks: chapter.document.blocks.map((block, index) =>
      index === target && "runs" in block
        ? { ...block, runs: [...block.runs, cite(referenceId, "kept-source")] }
        : block,
    ),
  };
  const replace = (item: typeof chapter) =>
    item.id === chapter.id ? { ...item, document } : item;
  return withCitations(
    {
      ...book,
      chapter: book.chapter && replace(book.chapter),
      remainingChapters: book.remainingChapters.map(replace),
    },
    [...bookCitations(book), { id: "kept-source", ...source("Tide tables") }],
  );
}

describe("citation references in backups and transfers", () => {
  test("full backups carry references in the active book and retained copies", async () => {
    const { snapshot } = await richSnapshot();
    snapshot.active.book = citing(snapshot.active.book, "active-reference");
    const retained = snapshot.recovery[0];
    if (!retained) throw new Error("Missing history");
    retained.saved.book = citing(retained.saved.book, "retained-reference");
    expect(await decodeBackup(await encodeBackup(snapshot))).toEqual(snapshot);
  });

  test("transfers declare version 3, keep links, and refuse an inconsistent version", async () => {
    const { snapshot } = await richSnapshot();
    const retained = snapshot.recovery[0];
    if (!retained) throw new Error("Missing history");
    retained.saved.book = citing(retained.saved.book, "retained-reference");
    snapshot.active.book = citing(snapshot.active.book, "active-reference");
    const transfer = decodeTransfer(
      encodeTransfer(createTransfer(snapshot, NOW)),
    );
    expect(transfer.documentVersion).toBe(3);
    const first = orderedChapters(transfer.active.book)[0];
    expect(JSON.stringify(first?.document)).toContain("active-reference");
    expect(bookCitations(transfer.active.book)).toEqual(
      bookCitations(snapshot.active.book),
    );
    expect(transferHistory(transfer.recovery, snapshot.recovery)).toEqual([]);
    const raw = JSON.parse(JSON.stringify(transfer));
    raw.documentVersion = 2;
    expect(() =>
      decodeTransfer(new TextEncoder().encode(JSON.stringify(raw))),
    ).toThrow(/inconsistent/);
  });
});
