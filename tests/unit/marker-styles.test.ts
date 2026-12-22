import { describe, expect, test } from "vitest";
import {
  MARKER_SYMBOLS,
  markerLabel,
  openAnchoredEditor,
  type ManuscriptDocument,
} from "../../src/features/manuscript";

const text = (value: string) => ({ text: value, marks: [] });
const footnote = (id: string) => ({
  kind: "footnote" as const,
  id,
  body: `Note ${id}`,
});
const cite = (id: string) => ({
  kind: "citation" as const,
  id,
  citationId: "tables",
});
/** A footnote, a citation reference and another footnote, in that order. */
const marked: ManuscriptDocument = {
  version: 3,
  blocks: [
    {
      id: "p1",
      kind: "paragraph",
      runs: [text("The tide"), footnote("f1"), text(" turned"), cite("r1")],
    },
    {
      id: "p2",
      kind: "paragraph",
      runs: [text("Gulls rose."), footnote("f2")],
    },
  ],
};
const many = (count: number): ManuscriptDocument => ({
  version: 2,
  blocks: [
    {
      id: "p1",
      kind: "paragraph",
      runs: Array.from({ length: count }, (_, index) => [
        text(`Word ${index}`),
        footnote(`f${index + 1}`),
      ]).flat(),
    },
  ],
});

function open(document: ManuscriptDocument) {
  const opened = openAnchoredEditor(structuredClone(document));
  if (opened.kind !== "editable") throw new Error(opened.reason);
  return opened.session;
}
const labels = (editor: ReturnType<typeof open>) =>
  editor.footnotes().map(({ id, number, label }) => [id, number, label]);
const at = (blockId: string, offset: number) => ({
  kind: "range" as const,
  from: { blockId, offset },
  to: { blockId, offset },
  excerpt: "",
});

describe("marker labels", () => {
  test("numbers count up, including multi-digit numbers", () => {
    expect(
      [1, 2, 9, 10, 11, 99, 100, 1234].map((n) => markerLabel(n, "numbers")),
    ).toEqual(["1", "2", "9", "10", "11", "99", "100", "1234"]);
  });

  test("symbols follow *, †, ‡, § and then double, triple and so on", () => {
    expect(MARKER_SYMBOLS).toEqual(["*", "†", "‡", "§"]);
    expect(
      Array.from({ length: 13 }, (_, index) =>
        markerLabel(index + 1, "symbols"),
      ),
    ).toEqual([
      "*",
      "†",
      "‡",
      "§",
      "**",
      "††",
      "‡‡",
      "§§",
      "***",
      "†††",
      "‡‡‡",
      "§§§",
      "****",
    ]);
    expect(markerLabel(40, "symbols")).toBe("§".repeat(10));
  });

  test("every label in a long chapter is distinct in both styles", () => {
    for (const style of ["numbers", "symbols"] as const) {
      const shown = Array.from({ length: 200 }, (_, index) =>
        markerLabel(index + 1, style),
      );
      expect(new Set(shown).size).toBe(shown.length);
    }
  });

  test("there is no marker zero or fraction", () => {
    for (const number of [0, -1, 1.5, Number.NaN, Number.MAX_VALUE])
      expect(() => markerLabel(number, "symbols")).toThrow(RangeError);
  });
});

describe("marker styles in the editor", () => {
  test("labels follow reading order for both marker kinds; numbers are the default", () => {
    const editor = open(marked);
    expect(labels(editor)).toEqual([
      ["f1", 1, "1"],
      ["r1", 2, "2"],
      ["f2", 3, "3"],
    ]);
    editor.setMarkerStyle("symbols");
    expect(labels(editor)).toEqual([
      ["f1", 1, "*"],
      ["r1", 2, "†"],
      ["f2", 3, "‡"],
    ]);
  });

  test("switching styles changes no content and adds no undo step", () => {
    const editor = open(marked);
    const before = editor.read();
    expect(editor.controls().canUndo).toBe(false);
    editor.setMarkerStyle("symbols");
    editor.setMarkerStyle("numbers");
    editor.setMarkerStyle("symbols");
    expect(editor.read()).toEqual(before);
    expect(editor.controls().canUndo).toBe(false);
    const footnotes = editor.footnotes();
    expect(footnotes[1]).toMatchObject({
      kind: "citation",
      citationId: "tables",
    });
    expect(footnotes[2]).toMatchObject({ kind: "footnote", body: "Note f2" });
  });

  test("insertion, removal, undo and redo relabel immediately in symbols", () => {
    const editor = open(marked);
    editor.setMarkerStyle("symbols");
    editor.reveal(at("p1", 0));
    const first = editor.insertFootnote("Opening note");
    expect(labels(editor).map(([id, , label]) => [id, label])).toEqual([
      [first, "*"],
      ["f1", "†"],
      ["r1", "‡"],
      ["f2", "§"],
    ]);
    editor.removeFootnote("f1");
    expect(labels(editor).map(([, , label]) => label)).toEqual(["*", "†", "‡"]);
    editor.undo();
    expect(labels(editor).map(([id, , label]) => [id, label])).toEqual([
      [first, "*"],
      ["f1", "†"],
      ["r1", "‡"],
      ["f2", "§"],
    ]);
    editor.undo();
    expect(labels(editor).map(([id, , label]) => [id, label])).toEqual([
      ["f1", "*"],
      ["r1", "†"],
      ["f2", "‡"],
    ]);
    editor.redo();
    expect(labels(editor)[0]?.[2]).toBe("*");
    expect(labels(editor)[1]).toEqual(["f1", 2, "†"]);
  });

  test("moving a marker by cut and paste relabels it by its new position", () => {
    const editor = open(marked);
    editor.setMarkerStyle("symbols");
    const document = editor.read().document;
    const [first, second] = document.blocks;
    if (!first || !second || !("runs" in first) || !("runs" in second))
      throw new Error("Missing paragraphs");
    // The paragraph order swaps, as moving the second paragraph up would.
    const moved = open({ ...document, blocks: [second, first] });
    moved.setMarkerStyle("symbols");
    expect(labels(moved).map(([id, , label]) => [id, label])).toEqual([
      ["f2", "*"],
      ["f1", "†"],
      ["r1", "‡"],
    ]);
  });

  test("overflow and double digits label correctly past four and nine markers", () => {
    const editor = open(many(12));
    expect(
      labels(editor)
        .slice(8)
        .map(([, , label]) => label),
    ).toEqual(["9", "10", "11", "12"]);
    editor.setMarkerStyle("symbols");
    expect(
      labels(editor)
        .slice(3, 6)
        .map(([, , label]) => label),
    ).toEqual(["§", "**", "††"]);
  });
});
