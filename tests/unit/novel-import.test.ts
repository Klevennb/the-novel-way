import { expect, it } from "vitest";
import { importedTitle, matchingNovels } from "../../src/features/library";

it("numbers imported copies without changing the portable title's spelling", () => {
  expect(
    importedTitle(
      "海",
      new Set(["海 (imported copy)", "海 (imported copy 2)"]),
    ),
  ).toBe("海 (imported copy 3)");
  expect(importedTitle("", new Set())).toBe("Untitled novel (imported copy)");
});

it("only offers to open available matches, even when two titles coincide", () => {
  const summary = {
    bookId: "a",
    title: "West",
    author: "",
    target: null,
    words: 0,
    revision: 0,
    editedAt: null,
  };
  expect(
    matchingNovels(
      [
        { id: "first", summary, lastOpenedAt: null },
        {
          id: "second",
          summary: { ...summary, bookId: "b" },
          lastOpenedAt: null,
        },
        { id: "broken", summary: null, lastOpenedAt: null },
      ],
      "a",
      new Set(["first", "broken"]),
    ),
  ).toEqual([
    { id: "first", title: "West", availability: "available" },
    { id: "broken", title: "Unavailable novel", availability: "unavailable" },
  ]);
});
