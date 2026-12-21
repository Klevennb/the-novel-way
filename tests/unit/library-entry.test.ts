import { describe, expect, test } from "vitest";
import {
  LEGACY_SLOT_KEY,
  associationKey,
  classifyRecord,
  portableBookId,
  readListing,
  recordAssociationSchema,
  slotEntry,
  type LibraryEntry,
} from "../../src/features/library";

const entry = (
  overrides: Partial<Pick<LibraryEntry, "id" | "storageKey" | "bookId">> = {},
): LibraryEntry => ({
  version: 1,
  id: "entry-1",
  storageKey: LEGACY_SLOT_KEY,
  bookId: "book-1",
  registeredAt: "2026-12-12T09:00:00.000Z",
  origin: "migrated",
  ...overrides,
});
const saved = (bookId: string, schemaVersion = 12) => ({
  revision: 3,
  book: { id: bookId, schemaVersion, futureField: true },
});

describe("portable book identity", () => {
  test("reads the identity of any schema version without validating it", () => {
    expect(portableBookId(saved("book-1", 999))).toBe("book-1");
  });
  test.each([null, undefined, "text", {}, { book: {} }, { book: { id: "" } }])(
    "reports an unreadable envelope %#",
    (raw) => expect(portableBookId(raw)).toBeNull(),
  );
});

describe("record classification", () => {
  test("associates a record of the entry's book with that entry", () => {
    expect(classifyRecord(saved("book-1"), entry())).toEqual({
      kind: "entry",
      entryId: "entry-1",
    });
  });
  test("keeps another book's record as explicit legacy, not history", () => {
    expect(classifyRecord(saved("book-2"), entry())).toEqual({
      kind: "legacy",
      reason: "other-book",
    });
  });
  test("keeps an unreadable record as legacy before considering the entry", () => {
    expect(classifyRecord({ garbage: true }, entry())).toEqual({
      kind: "legacy",
      reason: "unreadable",
    });
    expect(classifyRecord({ garbage: true }, null)).toEqual({
      kind: "legacy",
      reason: "unreadable",
    });
  });
  test("marks records retained without any current book", () => {
    expect(classifyRecord(saved("book-1"), null)).toEqual({
      kind: "legacy",
      reason: "no-current-book",
    });
  });
  test("an entry whose own dataset is unreadable claims no readable record", () => {
    expect(classifyRecord(saved("book-1"), entry({ bookId: null }))).toEqual({
      kind: "legacy",
      reason: "other-book",
    });
  });
});

describe("library listing", () => {
  test("one unreadable row does not hide the other entries", () => {
    const listing = readListing([
      { id: "entry-1", payload: entry() },
      { id: "broken", payload: { version: 99 } },
      { id: "mismatched", payload: entry({ id: "elsewhere" }) },
    ]);
    expect(listing.entries.map((item) => item.id)).toEqual(["entry-1"]);
    expect(listing.unreadable).toEqual(["broken", "mismatched"]);
  });
  test("distinguishes local entry identity from portable book identity", () => {
    const copies = readListing([
      { id: "entry-1", payload: entry() },
      {
        id: "entry-2",
        payload: entry({ id: "entry-2", storageKey: "entry-2" }),
      },
    ]);
    expect(copies.entries.map((item) => item.bookId)).toEqual([
      "book-1",
      "book-1",
    ]);
    expect(new Set(copies.entries.map((item) => item.id)).size).toBe(2);
  });
});

describe("legacy slot entry", () => {
  test("finds the entry using the legacy slot", () => {
    const listing = readListing([
      {
        id: "entry-2",
        payload: entry({ id: "entry-2", storageKey: "entry-2" }),
      },
      { id: "entry-1", payload: entry() },
    ]);
    expect(slotEntry(listing)?.id).toBe("entry-1");
  });
  test("an empty installation has no slot entry", () => {
    expect(slotEntry({ entries: [], unreadable: [] })).toBeNull();
  });
  test("refuses to guess when the slot entry may be unreadable", () => {
    expect(() => slotEntry({ entries: [], unreadable: ["broken"] })).toThrow(
      /could not be read/,
    );
  });
  test("refuses divergent claims on the same slot", () => {
    const listing = readListing([
      { id: "entry-1", payload: entry() },
      { id: "entry-2", payload: entry({ id: "entry-2" }) },
    ]);
    expect(() => slotEntry(listing)).toThrow(/More than one/);
  });
});

describe("record associations", () => {
  test("validates an association and keys it by store and record", () => {
    const association = {
      version: 1,
      store: "recovery",
      recordId: "point-1",
      owner: { kind: "legacy", reason: "other-book" },
    };
    expect(recordAssociationSchema.parse(association)).toEqual(association);
    expect(associationKey("recovery", "point-1")).toBe("recovery:point-1");
  });
  test("rejects unknown owners and stores", () => {
    expect(
      recordAssociationSchema.safeParse({
        version: 1,
        store: "assets",
        recordId: "x",
        owner: { kind: "entry", entryId: "entry-1" },
      }).success,
    ).toBe(false);
    expect(
      recordAssociationSchema.safeParse({
        version: 1,
        store: "books",
        recordId: "x",
        owner: { kind: "legacy", reason: "forgotten" },
      }).success,
    ).toBe(false);
  });
});
