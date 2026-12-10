import { describe, expect, test } from "vitest";
import {
  checkFrontMatter,
  ContentsNotSettledError,
  MAX_PRINT_PASSES,
  settlePages,
  type ChapterStarts,
} from "../../src/features/print/print-passes";
import { PageRangeError } from "../../src/features/print/artifact";

/** A layout whose chapter starts follow a script, one entry per pass. */
function scripted(...outcomes: ChapterStarts[]) {
  const printed: ChapterStarts[] = [];
  const layOut = (starts: ChapterStarts, pass: number) => {
    printed.push(starts);
    const outcome = outcomes[pass - 1];
    if (!outcome) throw new Error(`No outcome for pass ${pass}`);
    return Promise.resolve({ starts: outcome, pass });
  };
  return { printed, layOut };
}

describe("settling contents page numbers", () => {
  test("lays out once when nothing printed depends on page numbers", async () => {
    const { printed, layOut } = scripted({ a: 1, b: 4 });
    const settled = await settlePages(false, layOut);
    expect(settled.passes).toBe(1);
    expect(printed).toEqual([{}]);
  });

  test("prints the starts measured by the previous pass until they agree", async () => {
    const { printed, layOut } = scripted({ a: 3, b: 6 }, { a: 3, b: 6 });
    const settled = await settlePages(true, layOut);
    expect(settled).toEqual({
      result: { starts: { a: 3, b: 6 }, pass: 2 },
      passes: 2,
    });
    expect(printed).toEqual([{}, { a: 3, b: 6 }]);
  });

  test("accepts a later pass after the contents grew a page", async () => {
    const { printed, layOut } = scripted(
      { a: 3, b: 6 },
      { a: 4, b: 7 },
      { a: 4, b: 7 },
    );
    const settled = await settlePages(true, layOut);
    expect(settled.passes).toBe(3);
    expect(printed.at(-1)).toEqual(settled.result.starts);
  });

  test("never accepts printed numbers that differ from the destinations", async () => {
    const { layOut } = scripted({ a: 3 }, { a: 4 }, { a: 3 }, { a: 4 });
    const failure = settlePages(true, layOut);
    await expect(failure).rejects.toBeInstanceOf(ContentsNotSettledError);
    await expect(failure).rejects.toThrow(
      /after 3 layout passes, so no PDF was made\. Try again, or turn off “Contents”/,
    );
  });

  test("treats a chapter missing from either side as a difference", async () => {
    const { layOut } = scripted({ a: 3 }, { a: 3, b: 5 }, { a: 3, b: 5 });
    expect((await settlePages(true, layOut)).passes).toBe(3);
  });

  test("honours a smaller pass budget and keeps the default at three", async () => {
    expect(MAX_PRINT_PASSES).toBe(3);
    const { layOut } = scripted({ a: 2 });
    await expect(settlePages(true, layOut, 1)).rejects.toThrow(
      "after 1 layout passes",
    );
  });

  test("stops at the first failing pass", async () => {
    const failing = () => Promise.reject(new Error("Worker stopped"));
    await expect(settlePages(true, failing)).rejects.toThrow("Worker stopped");
  });
});

describe("front matter page count", () => {
  const cases: [boolean, boolean, number[], number[]][] = [
    [false, false, [0], [1, 2]],
    [true, false, [1], [0, 2]],
    [false, true, [1, 2, 5], [0]],
    [true, true, [2, 3, 6], [0, 1]],
  ];
  test.each(cases)(
    "title page %s, contents %s",
    (titlePage, contents, valid, invalid) => {
      for (const pages of valid)
        expect(() =>
          checkFrontMatter({ titlePage, contents }, pages),
        ).not.toThrow();
      for (const pages of invalid)
        expect(() => checkFrontMatter({ titlePage, contents }, pages)).toThrow(
          PageRangeError,
        );
    },
  );
});
