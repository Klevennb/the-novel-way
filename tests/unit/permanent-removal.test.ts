import { describe, expect, test } from "vitest";
import {
  RemovalRefusedError,
  TRASH_RETENTION_DAYS,
  checkRemoval,
  isRemovable,
  moveEntryToTrash,
  removableFrom,
  removalFailure,
  restoreEntryFromTrash,
  type LibraryEntry,
} from "../../src/features/library";

const MOVED_AT = "2026-11-20T10:00:00.000Z";
const ELIGIBLE_AT = "2026-12-20T10:00:00.000Z";
const JUST_BEFORE = "2026-12-20T09:59:59.999Z";
const free = { owner: null, generation: 5 };
const entry: LibraryEntry = {
  version: 2,
  id: "entry-1",
  storageKey: "entry-1",
  bookId: "book-1",
  registeredAt: "2026-11-01T09:00:00.000Z",
  origin: "created",
  trashedAt: MOVED_AT,
};

describe("Trash retention", () => {
  test("lasts thirty days of elapsed time", () => {
    expect(TRASH_RETENTION_DAYS).toBe(30);
    expect(removableFrom(MOVED_AT)).toBe(ELIGIBLE_AT);
  });
  test.each([
    [JUST_BEFORE, false],
    [ELIGIBLE_AT, true],
    ["2026-12-20T10:00:00.001Z", true],
    ["2027-03-01T00:00:00.000Z", true],
    [MOVED_AT, false],
  ])("at %s removable is %s", (now, expected) => {
    expect(isRemovable(MOVED_AT, now)).toBe(expected);
  });
  test("is unaffected by a daylight-saving change in local time", () => {
    // 30 × 24 hours after a time just before the US autumn change.
    expect(removableFrom("2026-10-31T12:00:00.000Z")).toBe(
      "2026-11-30T12:00:00.000Z",
    );
  });
});

describe("checking a confirmed removal", () => {
  test("accepts the confirmed trashed entry once eligible", () => {
    expect(() =>
      checkRemoval(entry, free, MOVED_AT, ELIGIBLE_AT),
    ).not.toThrow();
  });
  test("refuses just before the retention period ends", () => {
    expect(() => checkRemoval(entry, free, MOVED_AT, JUST_BEFORE)).toThrow(
      expect.objectContaining({ reason: "too-soon" }),
    );
  });
  test("refuses an entry restored since the confirmation", () => {
    const restored = restoreEntryFromTrash(entry, free).entry;
    expect(() => checkRemoval(restored, free, MOVED_AT, ELIGIBLE_AT)).toThrow(
      expect.objectContaining({ reason: "not-trashed" }),
    );
  });
  test("refuses a restore followed by a new move to Trash", () => {
    const restored = restoreEntryFromTrash(entry, free).entry;
    const again = moveEntryToTrash(restored, free, ELIGIBLE_AT).entry;
    // Even far in the future, the author confirmed a different Trash time.
    expect(() =>
      checkRemoval(again, free, MOVED_AT, "2027-06-01T00:00:00.000Z"),
    ).toThrow(expect.objectContaining({ reason: "changed" }));
  });
  test("refuses a version 1 entry, which is never trashed", () => {
    const { trashedAt: _unused, ...fields } = entry;
    void _unused;
    expect(() =>
      checkRemoval({ ...fields, version: 1 }, free, MOVED_AT, ELIGIBLE_AT),
    ).toThrow(expect.objectContaining({ reason: "not-trashed" }));
  });
  test("refuses while a tab holds editing control", () => {
    expect(() =>
      checkRemoval(
        entry,
        { owner: "tab", generation: 5 },
        MOVED_AT,
        ELIGIBLE_AT,
      ),
    ).toThrow(expect.objectContaining({ reason: "editing" }));
  });
});

describe("removal failure text", () => {
  test("explains refusals and hides storage internals", () => {
    const refusal = new RemovalRefusedError("too-soon");
    expect(removalFailure(refusal, "fallback")).toBe(refusal.message);
    expect(refusal.message).toContain("30 days");
    expect(removalFailure(new Error("IDB key path"), "fallback")).toBe(
      "fallback",
    );
  });
});
