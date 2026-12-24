import { describe, expect, test } from "vitest";
import {
  checkFrontMatter,
  ContentsNotSettledError,
  MAX_PRINT_PASSES,
  settlePages,
  type ChapterStarts,
} from "../../src/features/print/print-passes";
import { PageRangeError } from "../../src/features/print/artifact";
import {
  MAX_NOTE_PASSES,
  NotesNotSettledError,
  settleLayout,
  type PassInput,
} from "../../src/features/print/print-passes";
import {
  emptyNotePlan,
  type NotePlan,
} from "../../src/features/print/note-plan";

/** A plan placing entry `key` on `page` of chapter "c". */
const planOn = (page: number, key = "a"): NotePlan => ({
  ...emptyNotePlan(),
  pages: {
    c: { [page]: { segments: [{ note: key, from: 0, to: 1 }], minHeight: 0 } },
  },
});

/** A layout whose derived plans follow a script, one per pass. */
function plans(...outcomes: NotePlan[]) {
  const printed: PassInput[] = [];
  const layOut = (input: PassInput, pass: number) => {
    printed.push(input);
    const plan = outcomes[pass - 1];
    if (!plan) throw new Error(`No outcome for pass ${pass}`);
    return Promise.resolve({ starts: { c: 1 }, plan });
  };
  return { printed, layOut };
}

describe("settling footnote and citation entries", () => {
  test("prints each pass's plan until a pass reproduces the plan it used", async () => {
    const { printed, layOut } = plans(planOn(2), planOn(3), planOn(3));
    const settled = await settleLayout(
      { contents: false, notes: true },
      layOut,
    );
    expect(settled.passes).toBe(3);
    expect(printed.map((input) => input.plan)).toEqual([
      emptyNotePlan(),
      planOn(2),
      planOn(3),
    ]);
  });

  test("needs both the contents and the entries to agree", async () => {
    let pass = 0;
    const layOut = (input: PassInput) => {
      pass++;
      // Entries settle at once; the contents only on the third pass.
      return Promise.resolve({
        starts: { c: pass < 3 ? pass : 3 },
        plan: input.plan.pages.c ? input.plan : planOn(1),
      });
    };
    const settled = await settleLayout({ contents: true, notes: true }, layOut);
    expect(settled.passes).toBe(4);
  });

  test("entries that never settle stop with a way forward", async () => {
    expect(MAX_NOTE_PASSES).toBe(8);
    const flipping = (input: PassInput) =>
      Promise.resolve({
        starts: {},
        plan: input.plan.pages.c?.["1"] ? planOn(2) : planOn(1),
      });
    const failure = settleLayout({ contents: false, notes: true }, flipping);
    await expect(failure).rejects.toBeInstanceOf(NotesNotSettledError);
    await expect(failure).rejects.toThrow(
      /moved after 8 layout passes, so no PDF was made\. Change the text size, line spacing or page size/,
    );
  });
});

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
