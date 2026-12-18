import { describe, expect, test } from "vitest";
import { PrintWorkspace } from "../../src/features/print/print-workspace";
import {
  PrintService,
  type PrintGenerator,
} from "../../src/features/print/print-service";
import type { PrintPicture } from "../../src/features/print/print-input";
import {
  defaultPrintLayout,
  type PrintLayout,
  type PrintLayoutStore,
} from "../../src/features/print/print-layout";
import {
  createWritingBook,
  type SavedWritingBook,
} from "../../src/features/book";
import { richBook, NOW } from "./transfer-fixtures";

const LIVE = "0f1e2d3c-4b5a-4968-8776-000000000001";
const CUT = "0f1e2d3c-4b5a-4968-8776-000000000002";
const picture: PrintPicture = {
  id: LIVE,
  mediaType: "image/png",
  width: 4,
  height: 3,
  sha256: "c".repeat(64),
  bytes: new Uint8Array([137, 80, 78, 71]),
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function harness(saved: unknown = richBook(LIVE, CUT)) {
  let book = saved;
  const stored = new Map<string, unknown>();
  const saves: PrintLayout[] = [];
  let failSaves = false;
  const layouts: PrintLayoutStore = {
    load: async (bookId) => stored.get(bookId),
    save: async (bookId, layout) => {
      if (failSaves) throw new Error("quota");
      saves.push(layout);
      stored.set(bookId, layout);
    },
  };
  const available = new Map([[LIVE, picture]]);
  const reads: string[][] = [];
  const generated: string[] = [];
  const delays: number[] = [];
  // Generation itself is not under test here: runs never finish.
  const generate: PrintGenerator = (input) => {
    generated.push(JSON.stringify(input.layout));
    return new Promise(() => {});
  };
  const service = new PrintService(
    generate,
    {
      set: (run, delay) => {
        delays.push(delay);
        return setTimeout(run, 0);
      },
      clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    },
    () => "2026-12-10T00:00:00.000Z",
  );
  const workspace = new PrintWorkspace({
    load: async () => book,
    layouts,
    pictures: {
      read: async (ids) => {
        reads.push([...ids]);
        return new Map(
          ids.flatMap((id) => {
            const found = available.get(id);
            return found ? [[id, found] as const] : [];
          }),
        );
      },
    },
    service,
  });
  return {
    workspace,
    service,
    stored,
    saves,
    reads,
    generated,
    delays,
    available,
    setBook: (next: unknown) => (book = next),
    failSaves: (value: boolean) => (failSaves = value),
  };
}

describe("print workspace", () => {
  test("concurrent copies retain independent layouts while one load is delayed", async () => {
    const book = richBook(LIVE, CUT);
    let release = () => {};
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = harness(delayed.then(() => book));
    const second = harness(structuredClone(book));
    first.stored.set(book.book.id, { ...defaultPrintLayout, fontSize: 12 });
    second.stored.set(book.book.id, { ...defaultPrintLayout, fontSize: 14 });
    const waiting = first.workspace.refresh(0);
    await second.workspace.refresh(0);
    release();
    await waiting;
    await settle();
    expect(first.generated).toEqual([
      JSON.stringify(first.stored.get(book.book.id)),
    ]);
    expect(second.generated).toEqual([
      JSON.stringify(second.stored.get(book.book.id)),
    ]);
    first.service.dispose();
    second.service.dispose();
  });

  test("reader refresh picks up a layout changed in another tab without a book revision", async () => {
    const { workspace, stored, service } = harness();
    await workspace.refresh(0);
    if (workspace.book.kind !== "ready") throw new Error("Missing book");
    stored.set(workspace.book.bookId, { ...defaultPrintLayout, fontSize: 14 });
    await workspace.refresh(0, true);
    expect(workspace.layout.fontSize).toBe(14);
    service.dispose();
  });

  test("explains when there is no book, an unreadable book or no chapters", async () => {
    const none = harness(null);
    await none.workspace.refresh(0);
    expect(none.workspace.book).toEqual({ kind: "none" });
    expect(none.service.snapshot().activity).toMatchObject({
      kind: "unavailable",
      message: expect.stringMatching(/no book/),
    });
    const broken = harness({ revision: 1, book: { schemaVersion: 99 } });
    await broken.workspace.refresh(0);
    expect(broken.workspace.book).toEqual({ kind: "unreadable" });
    let next = 0;
    const blank = createWritingBook("UTC", {
      id: () => `id-${++next}`,
      now: () => NOW,
    });
    const empty = harness({ revision: 1, book: { ...blank, chapter: null } });
    await empty.workspace.refresh(0);
    expect(empty.service.snapshot().activity).toMatchObject({
      kind: "unavailable",
      message: expect.stringMatching(/no chapters/),
    });
  });

  test("stops with an actionable message when a printed picture is missing", async () => {
    const { workspace, service, available } = harness();
    available.clear();
    await workspace.refresh(0);
    expect(service.snapshot().activity).toMatchObject({
      kind: "unavailable",
      message: expect.stringMatching(/“Arrival” is missing or damaged/),
    });
    // The next refresh tries again, so a restored picture is picked up.
    available.set(LIVE, picture);
    await workspace.refresh(0);
    expect(service.snapshot().activity.kind).toBe("generating");
  });

  test("asks for one PDF per book revision and layout, reading pictures once", async () => {
    const { workspace, service, reads, setBook } = harness();
    await workspace.refresh(0);
    await workspace.refresh();
    await workspace.refresh();
    expect(reads).toEqual([[LIVE]]);
    expect(workspace.book).toMatchObject({ kind: "ready", revision: 9 });
    // A new revision with the same printed content keeps the same PDF.
    const same: SavedWritingBook = richBook(LIVE, CUT);
    same.revision = 10;
    setBook(same);
    await workspace.refresh();
    expect(reads).toHaveLength(2);
    expect(service.snapshot().activity.kind).toBe("generating");
    const retitled: SavedWritingBook = richBook(LIVE, CUT);
    retitled.revision = 11;
    retitled.book.title = "Another title";
    setBook(retitled);
    await workspace.refresh();
    expect(service.snapshot().activity.kind).toBe("waiting");
  });

  test("an overlapping refresh with the same inputs does not drop the request", async () => {
    const { workspace, service } = harness();
    await Promise.all([workspace.refresh(0), workspace.refresh(0)]);
    expect(service.snapshot().activity.kind).not.toBe("idle");
  });

  test("loads each book's own layout and reports unreadable layout", async () => {
    const { workspace, stored } = harness();
    stored.set("book-book", { ...defaultPrintLayout, trim: "letter" });
    await workspace.refresh(0);
    expect(workspace.layout.trim).toBe("6x9");
    const id = (richBook(LIVE, CUT).book as { id: string }).id;
    const other = harness();
    other.stored.set(id, { ...defaultPrintLayout, trim: "letter" });
    await other.workspace.refresh(0);
    expect(other.workspace.layout.trim).toBe("letter");
    expect(other.workspace.layoutUnreadable).toBe(false);
    const unreadable = harness();
    unreadable.stored.set(id, { trim: "letter" });
    await unreadable.workspace.refresh(0);
    expect(unreadable.workspace.layout).toEqual(defaultPrintLayout);
    expect(unreadable.workspace.layoutUnreadable).toBe(true);
  });

  test("stores a layout change and asks for a new PDF without touching the book", async () => {
    const { workspace, saves, delays, failSaves } = harness();
    const before = JSON.stringify(richBook(LIVE, CUT));
    await workspace.refresh(0);
    const larger = { ...defaultPrintLayout, fontSize: 12 };
    await workspace.setLayout(larger);
    expect(saves).toEqual([larger]);
    expect(workspace.saveStatus).toBe("saved");
    expect(delays.at(-1)).toBe(1000);
    failSaves(true);
    await workspace.setLayout({ ...larger, font: "sans" });
    expect(workspace.saveStatus).toBe("failed");
    expect(workspace.layout.font).toBe("sans");
    expect(JSON.stringify(richBook(LIVE, CUT))).toBe(before);
    await expect(
      workspace.setLayout({ ...larger, fontSize: 30 }),
    ).rejects.toThrow();
    await settle();
  });

  test("each front-matter choice asks for a new PDF and leaves the book alone", async () => {
    const { workspace, saves, generated } = harness();
    const before = JSON.stringify(richBook(LIVE, CUT));
    await workspace.refresh(0);
    await settle();
    const choices = [
      { titlePage: true, contents: false },
      { titlePage: true, contents: true },
      { titlePage: false, contents: true },
      { titlePage: false, contents: false },
    ];
    for (const frontMatter of choices) {
      await workspace.setLayout({ ...defaultPrintLayout, frontMatter });
      await settle();
    }
    expect(saves.map((layout) => layout.frontMatter)).toEqual(choices);
    expect(
      generated.map(
        (layout) => (JSON.parse(layout) as PrintLayout).frontMatter,
      ),
    ).toEqual([{ titlePage: false, contents: false }, ...choices]);
    expect(JSON.stringify(richBook(LIVE, CUT))).toBe(before);
  });

  test("ignores layout changes until a book is open", async () => {
    const { workspace, saves } = harness(null);
    await workspace.refresh(0);
    await workspace.setLayout(defaultPrintLayout);
    expect(saves).toEqual([]);
  });
});
