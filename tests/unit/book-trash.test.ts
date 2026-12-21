import { describe, expect, test } from "vitest";
import {
  LIBRARY_ENTRY_VERSION,
  TrashRefusedError,
  libraryEntrySchema,
  matchingNovels,
  moveEntryToTrash,
  readListing,
  restoreEntryFromTrash,
  trashFailure,
  trashOrder,
  trashedAt,
  trashedTitle,
  type CatalogSummary,
  type LibraryEntry,
  type TrashedNovel,
} from "../../src/features/library";

const MOVED_AT = "2026-12-20T10:00:00.000Z";
const v1: LibraryEntry = {
  version: 1,
  id: "entry-1",
  storageKey: "entry-1",
  bookId: "book-1",
  registeredAt: "2026-12-12T09:00:00.000Z",
  origin: "created",
};
const free = { owner: null, generation: 4 };
const summary = (title: string, bookId = "book-1"): CatalogSummary => ({
  revision: 2,
  bookId,
  title,
  author: "",
  words: 10,
  target: null,
  editedAt: null,
});

describe("library entry versions", () => {
  test("reads version 1 entries as never trashed without rewriting them", () => {
    expect(libraryEntrySchema.parse(v1)).toEqual(v1);
    expect(trashedAt(v1)).toBeNull();
  });
  test("reads the Trash time of version 2 entries", () => {
    const trashed = { ...v1, version: 2, trashedAt: MOVED_AT };
    expect(trashedAt(libraryEntrySchema.parse(trashed))).toBe(MOVED_AT);
    expect(LIBRARY_ENTRY_VERSION).toBe(2);
  });
  test.each([
    { ...v1, trashedAt: MOVED_AT },
    { ...v1, version: 2 },
    { ...v1, version: 2, trashedAt: "yesterday" },
    { ...v1, version: 3, trashedAt: null },
  ])("rejects an inconsistent or unknown entry %#", (payload) => {
    expect(readListing([{ id: "entry-1", payload }]).unreadable).toEqual([
      "entry-1",
    ]);
  });
});

describe("moving to Trash", () => {
  test("records the controlled time and fences earlier editing control", () => {
    const change = moveEntryToTrash(v1, free, MOVED_AT);
    expect(change.entry).toEqual({
      ...v1,
      version: 2,
      trashedAt: MOVED_AT,
    });
    expect(change.control).toEqual({ owner: null, generation: 5 });
    // The identity, storage key and portable book are unchanged.
    expect(libraryEntrySchema.parse(change.entry).id).toBe(v1.id);
  });
  test("refuses while a tab holds editing control", () => {
    expect(() =>
      moveEntryToTrash(v1, { owner: "tab", generation: 4 }, MOVED_AT),
    ).toThrow(expect.objectContaining({ reason: "editing" }));
  });
  test("refuses an entry already in Trash", () => {
    const { entry } = moveEntryToTrash(v1, free, MOVED_AT);
    expect(() => moveEntryToTrash(entry, free, MOVED_AT)).toThrow(
      expect.objectContaining({ reason: "already-trashed" }),
    );
  });
  test("refuses when the control generation cannot advance", () => {
    expect(() =>
      moveEntryToTrash(
        v1,
        { owner: null, generation: Number.MAX_SAFE_INTEGER },
        MOVED_AT,
      ),
    ).toThrow(expect.objectContaining({ reason: "control-limit" }));
  });
});

describe("restoring from Trash", () => {
  test("keeps the same identity, clears the Trash time and fences again", () => {
    const trashed = moveEntryToTrash(v1, free, MOVED_AT);
    const restored = restoreEntryFromTrash(trashed.entry, trashed.control);
    expect(restored.entry).toEqual({ ...v1, version: 2, trashedAt: null });
    expect(restored.control).toEqual({ owner: null, generation: 6 });
  });
  test("releases control a build without Trash may have claimed", () => {
    const { entry } = moveEntryToTrash(v1, free, MOVED_AT);
    expect(
      restoreEntryFromTrash(entry, { owner: "old", generation: 9 }).control,
    ).toEqual({ owner: null, generation: 10 });
  });
  test("refuses an entry that is not in Trash", () => {
    expect(() => restoreEntryFromTrash(v1, free)).toThrow(
      expect.objectContaining({ reason: "not-trashed" }),
    );
  });
});

describe("Trash listing and messages", () => {
  const novel = (id: string, at: string): TrashedNovel => ({
    id,
    summary: null,
    trashedAt: at,
  });
  test("orders by most recently trashed, then by entry ID", () => {
    const novels = [
      novel("b", "2026-12-01T00:00:00.000Z"),
      novel("c", "2026-12-03T00:00:00.000Z"),
      novel("a", "2026-12-01T00:00:00.000Z"),
    ];
    expect(trashOrder(novels).map(({ id }) => id)).toEqual(["c", "a", "b"]);
    expect(novels.map(({ id }) => id)).toEqual(["b", "c", "a"]);
  });
  test("titles unavailable and untitled novels", () => {
    expect(trashedTitle({ summary: null })).toBe("Unavailable novel");
    expect(trashedTitle({ summary: summary("  ") })).toBe("Untitled novel");
  });
  test("explains refusals and hides other failures behind the fallback", () => {
    expect(trashFailure(new TrashRefusedError("editing"), "x")).toMatch(
      /open for writing in another tab/,
    );
    expect(trashFailure(new Error("IDB internals"), "Fallback")).toBe(
      "Fallback",
    );
  });
});

describe("import matches in Trash", () => {
  test("lists trashed matches separately from bookshelf matches", () => {
    const shelf = [
      { id: "on-shelf", summary: summary("River"), lastOpenedAt: null },
      { id: "other", summary: summary("Hill", "book-2"), lastOpenedAt: null },
    ];
    const trash: TrashedNovel[] = [
      { id: "binned", summary: summary("River copy"), trashedAt: MOVED_AT },
      { id: "broken", summary: null, trashedAt: MOVED_AT },
      { id: "unrelated", summary: null, trashedAt: MOVED_AT },
    ];
    expect(matchingNovels(shelf, "book-1", new Set(["broken"]), trash)).toEqual(
      [
        { id: "on-shelf", availability: "available", title: "River" },
        { id: "binned", availability: "trashed", title: "River copy" },
        { id: "broken", availability: "trashed", title: "Unavailable novel" },
      ],
    );
  });
});
