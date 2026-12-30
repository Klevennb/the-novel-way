import { expect, test } from "vitest";
import { bookFileName, fileTitle } from "../../src/features/book";

const book = (title: string, reportingTimeZone = "UTC") => ({
  title,
  reportingTimeZone,
});
const NOON = "2026-12-30T12:00:00.000Z";

test("names each download after the book and its writing day", () => {
  expect(bookFileName(book("Harbour Story"), NOON, "backup")).toBe(
    "Harbour Story 2026-12-30.novelway",
  );
  expect(bookFileName(book("Harbour Story"), NOON, "recovery")).toBe(
    "Harbour Story 2026-12-30 recovery.json",
  );
  expect(bookFileName(book("Harbour Story"), NOON, "saved version")).toBe(
    "Harbour Story 2026-12-30 saved version.json",
  );
});

test("dates the file by the book's time zone, as progress does", () => {
  const lateEvening = "2026-12-31T03:30:00.000Z";
  expect(
    bookFileName(book("Tide", "America/Chicago"), lateEvening, "backup"),
  ).toBe("Tide 2026-12-30.novelway");
  expect(bookFileName(book("Tide", "Asia/Tokyo"), lateEvening, "backup")).toBe(
    "Tide 2026-12-31.novelway",
  );
});

test("replaces characters file systems refuse", () => {
  expect(fileTitle('Act I: "Who/What?" <draft> | v2*\\')).toBe(
    "Act I Who What draft v2",
  );
  expect(fileTitle("Line\nbreak\ttab\u0007bell")).toBe("Line break tab bell");
});

test("drops leading and trailing dots and spaces", () => {
  expect(fileTitle("  ...The End...  ")).toBe("The End");
  expect(fileTitle(".hidden")).toBe("hidden");
});

test("keeps letters from every script, and cuts long titles in whole characters", () => {
  expect(fileTitle("Le Café — 東京の夜")).toBe("Le Café — 東京の夜");
  const long = `${"a".repeat(79)}📖📖`;
  expect(Array.from(fileTitle(long))).toHaveLength(80);
  expect(fileTitle(long).endsWith("📖")).toBe(true);
});

test("falls back to the app's name when nothing usable is left", () => {
  expect(bookFileName(book(""), NOON, "backup")).toBe(
    "the-novel-way 2026-12-30.novelway",
  );
  expect(bookFileName(book(' / : * ? " . '), NOON, "recovery")).toBe(
    "the-novel-way 2026-12-30 recovery.json",
  );
});

test("an unusable time zone still names the file, by the UTC date", () => {
  expect(bookFileName(book("Tide", "Not/AZone"), NOON, "backup")).toBe(
    "Tide 2026-12-30.novelway",
  );
});
