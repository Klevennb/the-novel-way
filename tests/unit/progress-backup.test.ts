import { expect, test } from "vitest";
import {
  createWritingBook,
  changeChapters,
  type WritingBook,
} from "../../src/features/book";
import { editWritingBook } from "../../src/features/book/writing-book";
import {
  decodeBackup,
  encodeBackup,
  createTransfer,
  decodeTransfer,
  encodeTransfer,
} from "../../src/features/recovery";
import { progressSummary } from "../../src/features/progress";

test("whole-book backup and JSON transfer reinstate recorded progress instead of counting imported words", async () => {
  let instant = "2026-12-08T12:00:00.000Z";
  let sequence = 0;
  const ports = { id: () => `progress-${++sequence}`, now: () => instant };
  const initial = createWritingBook("UTC", ports);
  let book: WritingBook = editWritingBook(initial, "One two three four", ports);
  instant = "2026-12-09T12:00:00.000Z";
  book = changeChapters(
    book,
    { kind: "remove", id: initial.chapter.id },
    ports,
  );
  const snapshot = { active: { revision: 2, book }, recovery: [] };
  const expected = progressSummary(book, "2026-12-10T12:00:00.000Z");
  const backup = await decodeBackup(await encodeBackup(snapshot));
  const transfer = decodeTransfer(
    encodeTransfer(createTransfer(snapshot, instant)),
  );
  expect(
    progressSummary(backup.active.book, "2026-12-10T12:00:00.000Z"),
  ).toEqual(expected);
  expect(
    progressSummary(transfer.active.book, "2026-12-10T12:00:00.000Z"),
  ).toEqual(expected);
  expect(expected.todayGrowth).toBe(0);
  expect(expected.daily.map((day) => day.net)).toEqual([4, -4]);
});
