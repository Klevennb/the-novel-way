import { describe, expect, test } from "vitest";
import {
  createWritingBook,
  openWritingBook,
  orderedChapters,
  validateWritingTransition,
  WritingSession,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";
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
import { readerBook, readingText } from "../../src/features/reader";
import { NOW, richSnapshot } from "./transfer-fixtures";

const SECRET = "Harbour ledger SECRET";
const text = (value: string) => ({ text: value, marks: [] });
const marker = (id = "footnote-fixed", body = SECRET) => ({
  kind: "footnote" as const,
  id,
  body,
});

/** The book with a marker added to the first text block of its first chapter. */
function footnoted(book: WritingBook, id = "footnote-fixed"): WritingBook {
  const chapter = orderedChapters(book)[0];
  if (!chapter) throw new Error("No chapter");
  const target = chapter.document.blocks.findIndex((block) => "runs" in block);
  if (target < 0) throw new Error("No text block");
  const document: ManuscriptDocument = {
    version: 2,
    blocks: chapter.document.blocks.map((block, index) =>
      index === target && "runs" in block
        ? { ...block, runs: [...block.runs, marker(id)] }
        : block,
    ),
  };
  const replace = (item: typeof chapter) =>
    item.id === chapter.id ? { ...item, document } : item;
  return {
    ...book,
    chapter: book.chapter && replace(book.chapter),
    remainingChapters: book.remainingChapters.map(replace),
  };
}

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
      validateWritingTransition(saved.book, book);
      saved = structuredClone({ revision: revision + 1, book });
      return saved;
    },
  };
  const session = new WritingSession(saved, repository, ports);
  const blockId = () => {
    const block = session.activeChapter.document.blocks[0];
    if (!block) throw new Error("No block");
    return block.id;
  };
  return {
    session,
    saved: () => saved,
    failOnce: () => {
      failNext = true;
    },
    write(
      runs: ManuscriptDocument["blocks"][number] extends infer B
        ? B extends { runs: infer R }
          ? R
          : never
        : never,
    ) {
      session.editDocument({
        version: runs.some((run) => "kind" in run) ? 2 : 1,
        blocks: [{ id: blockId(), kind: "paragraph", runs }],
      });
    },
  };
}

describe("footnotes in a book", () => {
  test("adding, editing and removing footnotes adds no words or daily growth", async () => {
    const { session, saved, write } = harness();
    write([text("Three real words")]);
    write([
      text("Three real"),
      marker("f1", "Many words in the footnote"),
      text(" words"),
    ]);
    write([
      text("Three real"),
      marker("f1", "Edited footnote text"),
      text(" words"),
    ]);
    write([text("Three real words")]);
    await session.flush();
    const [first, ...rest] = saved().book.activity;
    expect(first).toMatchObject({ before: 0, after: 3 });
    for (const entry of rest) expect(entry.after).toBe(entry.before);
    expect(saved().book.chapter?.document.version).toBe(1);
  });

  test("a failed save keeps the footnote, and retry saves it", async () => {
    const { session, saved, write, failOnce } = harness();
    write([text("Kept"), marker("f1", "Unsaved source")]);
    failOnce();
    await session.flush();
    expect(session.state.status).toBe("failed");
    expect(
      JSON.parse(session.recoveryDownload()).book.chapter.document.blocks[0]
        .runs[1],
    ).toEqual(marker("f1", "Unsaved source"));
    await session.flush();
    expect(saved().book.chapter?.document).toMatchObject({
      version: 2,
      blocks: [{ runs: [text("Kept"), marker("f1", "Unsaved source")] }],
    });
  });

  test("the plain-text path refuses chapters with footnotes rather than dropping them", () => {
    const { session, write } = harness();
    write([text("Kept"), marker()]);
    expect(() => session.edit("Replaced")).toThrow(/canonical editor/);
    expect(session.activeChapter.document.version).toBe(2);
  });

  test("older chapters open unchanged and need no storage upgrade", async () => {
    const { session } = harness();
    const raw = { revision: 1, book: session.state.book };
    const bytes = JSON.stringify(raw);
    expect(openWritingBook(raw)).toMatchObject({ kind: "editable" });
    expect(storageUpgradeState(raw)).toBe("current");
    expect(JSON.stringify(raw)).toBe(bytes);
    const { snapshot } = await richSnapshot();
    expect(storageUpgradeState(snapshot.active)).toBe("current");
    expect(
      storageUpgradeState({
        ...snapshot.active,
        book: footnoted(snapshot.active.book),
      }),
    ).toBe("current");
  });

  test("malformed footnote records keep the stored book in recovery, unchanged", () => {
    const { session } = harness();
    const book = footnoted(session.state.book);
    const chapter = book.chapter;
    if (!chapter) throw new Error("No chapter");
    const variants = [
      { ...chapter.document, version: 1 },
      {
        ...chapter.document,
        blocks: chapter.document.blocks.map((block) =>
          "runs" in block
            ? {
                ...block,
                runs: block.runs.map((run) =>
                  "kind" in run ? { ...run, body: "" } : run,
                ),
              }
            : block,
        ),
      },
      {
        ...chapter.document,
        version: 3,
      },
    ].map((document) => ({
      revision: 2,
      book: { ...book, chapter: { ...chapter, document } },
    }));
    for (const raw of variants) {
      const bytes = JSON.stringify(raw);
      expect(openWritingBook(raw)).toEqual({ kind: "recovery", raw });
      expect(JSON.stringify(raw)).toBe(bytes);
    }
  });

  test("chapter trash and restoration keep footnotes intact", async () => {
    const { session, saved, write } = harness();
    write([text("Cited"), marker("f1", "Trash-safe source")]);
    const id = session.activeChapter.id;
    session.changeChapters({ kind: "create", title: "Second" });
    session.changeChapters({ kind: "remove", id });
    expect(session.state.book.trash[0]?.chapter.document.version).toBe(2);
    session.changeChapters({ kind: "restore", id });
    await session.flush();
    const restored = orderedChapters(saved().book).find(
      (item) => item.id === id,
    );
    expect(restored?.document.blocks[0]).toMatchObject({
      runs: [text("Cited"), marker("f1", "Trash-safe source")],
    });
  });

  test("the reader shows footnotes without changing the reading text", async () => {
    const { snapshot } = await richSnapshot();
    const book = footnoted(snapshot.active.book);
    const texts = (reader: ReturnType<typeof readerBook>) =>
      reader.chapters.map((chapter) => chapter.blocks.map(readingText));
    expect(texts(readerBook(book))).toEqual(
      texts(readerBook(snapshot.active.book)),
    );
    const markers = readerBook(book)
      .chapters.flatMap((chapter) => chapter.blocks)
      .flatMap((block) => ("runs" in block ? block.runs : []))
      .filter((run) => "kind" in run);
    expect(markers).toEqual([
      {
        id: "footnote-fixed",
        number: 1,
        label: "1",
        kind: "footnote",
        body: SECRET,
      },
    ]);
  });
});

describe("footnotes in backups and transfers", () => {
  test("full backups carry footnotes in the active book and retained copies", async () => {
    const { snapshot } = await richSnapshot();
    snapshot.active.book = footnoted(snapshot.active.book, "active-note");
    const retained = snapshot.recovery[0];
    if (!retained) throw new Error("Missing history");
    retained.saved.book = footnoted(retained.saved.book, "retained-note");
    const decoded = await decodeBackup(await encodeBackup(snapshot));
    expect(decoded).toEqual(snapshot);
  });

  test("transfers declare document version 2 only when a chapter has a footnote", async () => {
    const { snapshot } = await richSnapshot();
    const plain = decodeTransfer(encodeTransfer(createTransfer(snapshot, NOW)));
    expect(plain.documentVersion).toBe(1);
    // A footnote only in a retained copy still needs version 2.
    const retained = snapshot.recovery[0];
    if (!retained) throw new Error("Missing history");
    retained.saved.book = footnoted(retained.saved.book, "retained-note");
    const transfer = decodeTransfer(
      encodeTransfer(createTransfer(snapshot, NOW)),
    );
    expect(transfer.documentVersion).toBe(2);
    expect(JSON.stringify(transfer.recovery)).toContain("retained-note");
    expect(transferHistory(transfer.recovery, snapshot.recovery)).toEqual([]);
  });

  test("active footnotes round trip, and inconsistent or newer versions are refused", async () => {
    const { snapshot } = await richSnapshot();
    snapshot.active.book = footnoted(snapshot.active.book, "active-note");
    const transfer = decodeTransfer(
      encodeTransfer(createTransfer(snapshot, NOW)),
    );
    // Pictures become omitted in a transfer; text blocks travel unchanged.
    const textBlocks = (book: WritingBook) =>
      orderedChapters(book)[0]?.document.blocks.filter(
        (block) => "runs" in block,
      );
    expect(textBlocks(transfer.active.book)).toEqual(
      textBlocks(snapshot.active.book),
    );
    expect(JSON.stringify(textBlocks(transfer.active.book))).toContain(
      "active-note",
    );
    const encode = (change: (raw: { documentVersion: number }) => void) => {
      const raw = JSON.parse(JSON.stringify(transfer));
      change(raw);
      return new TextEncoder().encode(JSON.stringify(raw));
    };
    expect(() =>
      decodeTransfer(encode((raw) => (raw.documentVersion = 1))),
    ).toThrow(/inconsistent/);
    expect(() =>
      decodeTransfer(encode((raw) => (raw.documentVersion = 4))),
    ).toThrow(/newer version/);
  });
});
