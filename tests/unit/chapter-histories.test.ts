import { expect, test } from "vitest";
import { ChapterHistories } from "../../src/features/book/chapter-histories";
test("evicts the least recently visited inactive chapter", () => {
  const histories = new ChapterHistories<number>();
  for (let i = 0; i < 10; i++) histories.remember(String(i), "doc", i);
  expect(histories.take("0", "doc")).toBe(0);
  histories.remember("0", "doc", 0);
  histories.remember("10", "doc", 10);
  expect(histories.take("1", "doc")).toBeUndefined();
  expect(histories.take("0", "doc")).toBe(0);
  expect(histories.take("10", "doc")).toBe(10);
});
test("discards mismatched documents permanently and clears histories on release", () => {
  const histories = new ChapterHistories<number>();
  histories.remember("first", "old", 1);
  expect(histories.take("first", "new")).toBeUndefined();
  expect(histories.take("first", "old")).toBeUndefined();
  histories.remember("second", "doc", 2);
  histories.clear();
  expect(histories.take("second", "doc")).toBeUndefined();
});
