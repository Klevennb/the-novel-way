import { expect, test } from "vitest";
import {
  MAX_REMEMBERED_CURSORS,
  parseWritingPlace,
  rememberPlace,
} from "../../src/features/book/writing-place";

test("a stored place is accepted only when it is well formed", () => {
  const place = {
    chapterId: "c1",
    scrollY: 240,
    cursors: { c1: { anchor: 4, head: 9 } },
  };
  expect(parseWritingPlace(place)).toEqual(place);
  expect(parseWritingPlace(null)).toBeUndefined();
  expect(parseWritingPlace("c1")).toBeUndefined();
  expect(
    parseWritingPlace({ ...place, cursors: { c1: { anchor: -1, head: 0 } } }),
  ).toBeUndefined();
  expect(parseWritingPlace({ ...place, scrollY: Infinity })).toBeUndefined();
});

test("visiting a chapter records it last and forgets removed chapters", () => {
  const first = rememberPlace(
    undefined,
    { chapterId: "c1", scrollY: 100, cursor: { anchor: 3, head: 3 } },
    ["c1", "c2"],
  );
  const second = rememberPlace(
    first,
    { chapterId: "c2", scrollY: -5, cursor: { anchor: 1, head: 8 } },
    ["c1", "c2"],
  );
  expect(second).toEqual({
    chapterId: "c2",
    scrollY: 0,
    cursors: { c1: { anchor: 3, head: 3 }, c2: { anchor: 1, head: 8 } },
  });
  const afterRemoval = rememberPlace(
    second,
    { chapterId: "c2", scrollY: 0, cursor: { anchor: 2, head: 2 } },
    ["c2"],
  );
  expect(Object.keys(afterRemoval.cursors)).toEqual(["c2"]);
});

test("only the most recently visited cursors are kept", () => {
  const ids = Array.from(
    { length: MAX_REMEMBERED_CURSORS + 10 },
    (_, index) => `c${index}`,
  );
  let place = undefined;
  for (const id of ids)
    place = rememberPlace(
      place,
      { chapterId: id, scrollY: 0, cursor: { anchor: 1, head: 1 } },
      ids,
    );
  const kept = Object.keys(place?.cursors ?? {});
  expect(kept).toHaveLength(MAX_REMEMBERED_CURSORS);
  expect(kept.at(-1)).toBe(ids.at(-1));
  expect(kept).not.toContain("c0");
});

test("recovery copies gain only the drafts that exist", async () => {
  const { withUnprocessedDrafts } =
    await import("../../src/features/book/writing-recovery");
  const base = JSON.stringify({ format: "the-novel-way-recovery" }, null, 2);
  expect(withUnprocessedDrafts(base, { a: undefined })).toBe(base);
  expect(
    JSON.parse(withUnprocessedDrafts(base, { a: undefined, b: { text: "" } })),
  ).toEqual({ format: "the-novel-way-recovery", b: { text: "" } });
});
