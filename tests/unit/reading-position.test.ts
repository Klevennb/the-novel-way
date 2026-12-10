import { describe, expect, test } from "vitest";
import {
  firstReached,
  positionIn,
  resolvePosition,
  type ReaderBook,
  type ReaderChapter,
} from "../../src/features/reader";

const paragraph = (id: string, text: string) => ({
  id,
  kind: "paragraph" as const,
  runs: text ? [{ text, marks: [] }] : [],
});
const chapter = (id: string, ...ids: string[]): ReaderChapter => ({
  id,
  title: id,
  blocks: ids.map((block) => paragraph(block, `${block} text here`)),
});
const book = (...chapters: ReaderChapter[]): ReaderBook => ({
  title: "Book",
  chapters,
});

describe("reading positions", () => {
  const original = book(chapter("c1", "a", "b"), chapter("c2", "x", "y", "z"));

  test("records identity, ordinals and a clamped text offset", () => {
    expect(positionIn(original, "c2", "y", 4)).toEqual({
      chapterId: "c2",
      chapterIndex: 1,
      blockId: "y",
      blockIndex: 1,
      offset: 4,
    });
    expect(positionIn(original, "c2", "y", 999).offset).toBe(
      "y text here".length,
    );
    expect(positionIn(original, "c1", null, 7)).toMatchObject({
      blockId: null,
      offset: 0,
    });
    expect(() => positionIn(original, "gone", null)).toThrow(/chapter/);
    expect(() => positionIn(original, "c1", "gone")).toThrow(/passage/);
  });

  test("starts at the first chapter without a remembered place", () => {
    expect(resolvePosition(original, null)).toMatchObject({
      chapterId: "c1",
      blockId: null,
      match: "exact",
    });
    expect(resolvePosition(book(), null)).toBeNull();
    expect(resolvePosition(book(), positionIn(original, "c1", "a"))).toBeNull();
  });

  test("restores the exact block and offset", () => {
    const stored = positionIn(original, "c2", "z", 3);
    expect(resolvePosition(original, stored)).toEqual({
      ...stored,
      match: "exact",
    });
  });

  test("follows a moved block and a moved chapter by identity", () => {
    const stored = positionIn(original, "c2", "z", 3);
    const reordered = book(chapter("c2", "z", "x"), chapter("c1", "a", "b"));
    expect(resolvePosition(reordered, stored)).toEqual({
      chapterId: "c2",
      chapterIndex: 0,
      blockId: "z",
      blockIndex: 0,
      offset: 3,
      match: "block-moved",
    });
  });

  test("falls back to the nearest surviving block by former order", () => {
    const stored = positionIn(original, "c2", "y", 5);
    const edited = book(
      original.chapters[0] as ReaderChapter,
      chapter("c2", "x", "z"),
    );
    expect(resolvePosition(edited, stored)).toMatchObject({
      chapterId: "c2",
      blockId: "z",
      offset: 0,
      match: "nearest-block",
    });
    const shortened = book(chapter("c1", "a"), chapter("c2", "x"));
    expect(
      resolvePosition(shortened, positionIn(original, "c2", "z")),
    ).toMatchObject({ blockId: "x", match: "nearest-block" });
    const emptied = book(chapter("c1"), chapter("c2"));
    expect(
      resolvePosition(emptied, positionIn(original, "c2", "z")),
    ).toMatchObject({ chapterId: "c2", blockId: null, match: "nearest-block" });
  });

  test("falls back to the nearest surviving chapter by former order", () => {
    const stored = positionIn(original, "c2", "y", 2);
    expect(
      resolvePosition(book(chapter("c1", "a"), chapter("c3", "m")), stored),
    ).toMatchObject({
      chapterId: "c3",
      blockId: null,
      match: "nearest-chapter",
    });
    expect(resolvePosition(book(chapter("c1", "a")), stored)).toMatchObject({
      chapterId: "c1",
      match: "nearest-chapter",
    });
  });

  test("clamps an offset beyond shortened text", () => {
    const stored = positionIn(original, "c1", "b", 9);
    const shorter = book({
      id: "c1",
      title: "c1",
      blocks: [paragraph("a", "a"), paragraph("b", "bb")],
    });
    expect(resolvePosition(shorter, stored)).toMatchObject({
      blockId: "b",
      offset: 2,
      match: "exact",
    });
  });
});

describe("finding the first reached index", () => {
  test("binary searches a monotonic predicate", () => {
    expect(firstReached(10, (index) => index >= 4)).toBe(4);
    expect(firstReached(10, () => true)).toBe(0);
    expect(firstReached(10, () => false)).toBe(10);
    expect(firstReached(0, () => true)).toBe(0);
  });
});
