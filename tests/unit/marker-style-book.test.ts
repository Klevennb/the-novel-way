import { describe, expect, test } from "vitest";
import {
  bookCitations,
  bookMarkerStyle,
  createWritingBook,
  openWritingBook,
  orderedChapters,
  savedWritingBookSchema,
  validateWritingTransition,
  withCitations,
  withCover,
  withMarkerStyle,
  WritingSession,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";
import type { CitationFields } from "../../src/features/citations/content";
import { manuscriptWords } from "../../src/features/book";
import {
  createTransfer,
  decodeBackup,
  decodeTransfer,
  encodeBackup,
  encodeTransfer,
  storageUpgradeState,
  transferHistory,
} from "../../src/features/recovery";
import { NOW, richSnapshot } from "./transfer-fixtures";

const text = (value: string) => ({ text: value, marks: [] });
const footnote = (id: string) => ({
  kind: "footnote" as const,
  id,
  body: `Note ${id}`,
});
const source: CitationFields = {
  kind: "book",
  title: "Tide tables",
  creators: "Harbour Office",
  publication: "",
  published: "1931",
  url: "",
  details: "",
};

function harness() {
  let sequence = 0;
  const ports = { id: () => `id-${++sequence}`, now: () => NOW };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  const repository = {
    load: async () => saved,
    create: async () => saved,
    save: async (revision: number, book: WritingBook) => {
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
  const write = (runs: Parameters<typeof paragraph>[1]) => {
    const block = session.activeChapter.document.blocks[0];
    if (!block) throw new Error("No block");
    session.editDocument({
      version: runs.some((run) => "kind" in run) ? 2 : 1,
      blocks: [paragraph(block.id, runs)],
    });
  };
  return { session, saved: () => saved, write, ports };
}
const paragraph = (
  id: string,
  runs: (ReturnType<typeof text> | ReturnType<typeof footnote>)[],
) => ({ id, kind: "paragraph" as const, runs });

const COVER = "0b7a3c1e-5d2f-4a6b-9c8d-7e6f5a4b3c2d";
const symbolic = (book: WritingBook) => withMarkerStyle(book, "symbols");

describe("marker style in the book", () => {
  test("earlier books use numbers; only symbols need schema 15", () => {
    const book = createWritingBook("UTC", {
      id: () => crypto.randomUUID(),
      now: () => NOW,
    });
    expect(bookMarkerStyle(book)).toBe("numbers");
    expect(book.schemaVersion).toBe(12);
    const marked = symbolic(book);
    expect(marked).toMatchObject({ schemaVersion: 15, markerStyle: "symbols" });
    expect(bookMarkerStyle(marked)).toBe("symbols");
    expect(Object.keys(marked)).toEqual([...Object.keys(book), "markerStyle"]);
    const back = withMarkerStyle(marked, "numbers");
    expect(back).toEqual(book);
    expect(Object.keys(back)).toEqual(Object.keys(book));
  });

  test("the style survives cover and citation changes, and they survive it", () => {
    const base = createWritingBook("UTC", {
      id: () => crypto.randomUUID(),
      now: () => NOW,
    });
    const citation = { id: "c1", ...source };
    const full = symbolic(withCitations(withCover(base, COVER), [citation]));
    expect(full).toMatchObject({
      schemaVersion: 15,
      cover: { assetId: COVER },
      citations: [citation],
      markerStyle: "symbols",
    });
    const uncited = withCitations(full, []);
    expect(uncited.schemaVersion).toBe(15);
    expect("citations" in uncited).toBe(false);
    expect(withCover(uncited, null)).toMatchObject({ schemaVersion: 15 });
    expect(withMarkerStyle(full, "numbers")).toMatchObject({
      schemaVersion: 14,
      cover: { assetId: COVER },
      citations: [citation],
    });
    expect(
      withMarkerStyle(withCover(base, COVER), "numbers").schemaVersion,
    ).toBe(13);
    for (const book of [full, uncited])
      expect(savedWritingBookSchema.parse({ revision: 1, book }).book).toEqual(
        book,
      );
  });

  test("stored styles must use the oldest schema that holds them", () => {
    const book = createWritingBook("UTC", {
      id: () => crypto.randomUUID(),
      now: () => NOW,
    });
    const marked = symbolic(book);
    for (const invalid of [
      { ...marked, markerStyle: "numbers" },
      { ...marked, markerStyle: "roman" },
      { ...book, markerStyle: "symbols" },
      { ...book, schemaVersion: 15 },
      { ...marked, citations: [] },
    ])
      expect(
        savedWritingBookSchema.safeParse({ revision: 1, book: invalid })
          .success,
      ).toBe(false);
  });
});

describe("switching the marker style while writing", () => {
  test("switching changes no text, targets, notes or progress and adds no activity", async () => {
    const { session, saved, write } = harness();
    write([text("The tide"), footnote("f1"), text(" turned.")]);
    await session.flush();
    const before = structuredClone(saved().book);
    session.updateMarkerStyle("symbols");
    await session.flush();
    const after = saved().book;
    expect(bookMarkerStyle(after)).toBe("symbols");
    expect(orderedChapters(after)).toEqual(orderedChapters(before));
    expect(after.activity).toEqual(before.activity);
    expect(after.notes).toEqual(before.notes);
    expect(manuscriptWords(after)).toBe(manuscriptWords(before));
    expect(saved().revision).toBe(2);
  });

  test("choosing the current style queues nothing", async () => {
    const { session, saved } = harness();
    session.updateMarkerStyle("numbers");
    expect(session.state.status).not.toBe("unsaved");
    await session.flush();
    expect(saved().revision).toBe(0);
  });

  test("a tab without editing control cannot switch, and nothing changes", () => {
    const { saved } = harness();
    const repository = {
      load: async () => saved(),
      create: async () => saved(),
      save: async () => {
        throw new Error("A read-only tab must not save");
      },
    };
    const ports = { id: () => "unused", now: () => NOW };
    const session = new WritingSession(saved(), repository, ports, false);
    expect(() => session.updateMarkerStyle("symbols")).toThrow(
      /Take editing control before changing the marker style/,
    );
    expect(bookMarkerStyle(session.state.book)).toBe("numbers");
  });

  test("the saved style reopens as stored, without an upgrade", async () => {
    const { session, saved } = harness();
    session.updateMarkerStyle("symbols");
    await session.flush();
    const raw = structuredClone(saved());
    const opened = openWritingBook(raw);
    expect(opened).toMatchObject({ kind: "editable" });
    if (opened.kind === "editable")
      expect(bookMarkerStyle(opened.saved.book)).toBe("symbols");
    expect(storageUpgradeState(raw)).toBe("current");
  });

  test("recovering a chapter from a restore point keeps the current style", () => {
    const { session, write } = harness();
    const chapterId = session.activeChapter.id;
    write([text("Kept"), footnote("f1")]);
    const point = structuredClone(session.state.book);
    write([text("Rewritten")]);
    session.updateMarkerStyle("symbols");
    session.recoverChapter(point, chapterId);
    expect(bookMarkerStyle(session.state.book)).toBe("symbols");
    expect(JSON.stringify(session.activeChapter.document)).toContain("f1");
  });
});

describe("marker style in backups and transfers", () => {
  test("full backups keep the style in the active book and retained copies", async () => {
    const { snapshot } = await richSnapshot();
    snapshot.active.book = symbolic(snapshot.active.book);
    const retained = snapshot.recovery[0];
    if (!retained) throw new Error("Missing history");
    retained.saved.book = symbolic(retained.saved.book);
    const restored = await decodeBackup(await encodeBackup(snapshot));
    expect(restored).toEqual(snapshot);
    expect(bookMarkerStyle(restored.active.book)).toBe("symbols");
  });

  test("transfers declare schema 15 only for symbols and keep the style", async () => {
    const { snapshot } = await richSnapshot();
    const numbered = decodeTransfer(
      encodeTransfer(createTransfer(snapshot, NOW)),
    );
    expect(numbered.schemaVersion).toBeLessThan(15);
    expect(bookMarkerStyle(numbered.active.book)).toBe("numbers");
    const citations = bookCitations(snapshot.active.book);
    snapshot.active.book = symbolic(snapshot.active.book);
    const transfer = decodeTransfer(
      encodeTransfer(createTransfer(snapshot, NOW)),
    );
    expect(transfer.schemaVersion).toBe(15);
    expect(bookMarkerStyle(transfer.active.book)).toBe("symbols");
    expect(bookCitations(transfer.active.book)).toEqual(citations);
    expect(transferHistory(transfer.recovery, snapshot.recovery)).toEqual([]);
  });

  test("a transfer from a newer schema is refused as newer", async () => {
    const { snapshot } = await richSnapshot();
    snapshot.active.book = symbolic(snapshot.active.book);
    const raw = JSON.parse(
      new TextDecoder().decode(encodeTransfer(createTransfer(snapshot, NOW))),
    );
    raw.schemaVersion = 16;
    raw.active.book.schemaVersion = 16;
    expect(() =>
      decodeTransfer(new TextEncoder().encode(JSON.stringify(raw))),
    ).toThrow(/newer version/);
  });
});
