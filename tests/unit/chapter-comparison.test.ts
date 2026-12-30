import { expect, test } from "vitest";
import { compareChapters } from "../../src/features/book/chapter-comparison";
import type {
  ManuscriptDocument,
  TextRun,
} from "../../src/features/manuscript/content";

function chapter(...lines: TextRun[][]): ManuscriptDocument {
  return {
    version: 1,
    blocks: lines.map((runs, i) => ({
      kind: "paragraph",
      id: String(i),
      runs,
    })),
  };
}
const plain = (text: string): TextRun => ({ text, marks: [] });

test("emphasis changes are visible and do not rewrite either version", () => {
  const bold: TextRun = { text: "Wait", marks: ["bold"] };
  const italic: TextRun = { text: "Wait", marks: ["italic"] };
  const saved = chapter([bold, plain(" here")]);
  const draft = chapter([italic, plain(" here")]);
  const original = structuredClone({ saved, draft });
  const comparison = compareChapters(saved, draft);
  expect(comparison.saved[0]).toEqual({ ...bold, changed: true });
  expect(comparison.draft[0]).toEqual({ ...italic, changed: true });
  expect(comparison.draft[1]).toEqual({ ...plain(" here"), changed: false });
  expect({ saved, draft }).toEqual(original);
});

test("an empty side keeps all the other side's text including blank lines", () => {
  const full = chapter([plain("  Start")], [], [plain("End 🌊")]);
  const marked = [{ ...plain("  Start\n\nEnd 🌊"), changed: true }];
  expect(compareChapters(chapter([]), full)).toMatchObject({
    saved: [],
    draft: marked,
  });
  expect(compareChapters(full, undefined)).toMatchObject({
    saved: marked,
    draft: [],
  });
});

test("splitting a word around a footnote does not change its prose", () => {
  const draft: ManuscriptDocument = {
    version: 2,
    blocks: [
      {
        id: "p",
        kind: "paragraph",
        runs: [
          plain("sea"),
          { kind: "footnote", id: "f", body: "Extra detail" },
          plain("side"),
        ],
      },
    ],
  };
  const result = compareChapters(chapter([plain("seaside")]), draft);
  expect(result.draft).toEqual([{ ...plain("seaside"), changed: false }]);
});

test("an inserted blank paragraph is marked independently of the surrounding words", () => {
  const before = chapter([plain("First")], [plain("Last")]);
  const after = chapter([plain("First")], [], [plain("Last")]);
  const { saved, draft } = compareChapters(before, after);
  expect(draft.filter((run) => run.changed)).toEqual([
    { ...plain("\n"), changed: true },
  ]);
  expect(saved).toEqual([{ ...plain("First\nLast"), changed: false }]);
});

test("a large rewrite still recovers both complete chapters", () => {
  const oldText = "before ".repeat(1200);
  const newText = "after ".repeat(1200);
  const result = compareChapters(
    chapter([plain(oldText)]),
    chapter([plain(newText)]),
  );
  expect(result.coarse).toBe(true);
  expect(result.saved.map((run) => run.text).join("")).toBe(oldText);
  expect(result.draft.map((run) => run.text).join("")).toBe(newText);
});

test("keeps both paragraphs and marks only the replaced words", () => {
  const result = compareChapters(
    chapter([plain("At dawn.")], [plain("The tide fell.")]),
    chapter([plain("At dawn.")], [plain("The tide rose.")]),
  );
  expect(result.saved).toEqual([
    { ...plain("At dawn.\nThe tide "), changed: false },
    { ...plain("fell"), changed: true },
    { ...plain("."), changed: false },
  ]);
  expect(result.draft).toEqual([
    { ...plain("At dawn.\nThe tide "), changed: false },
    { ...plain("rose"), changed: true },
    { ...plain("."), changed: false },
  ]);
});
