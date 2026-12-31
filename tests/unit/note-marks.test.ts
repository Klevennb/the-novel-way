import { expect, it } from "vitest";
import { EditorState, TextSelection } from "prosemirror-state";
import { DecorationSet } from "prosemirror-view";
import type {
  ManuscriptDocument,
  RangeAnchor,
  TrackedAnchor,
} from "../../src/features/manuscript";
import { toEditor } from "../../src/features/manuscript/conversion";
import {
  noteAtSelection,
  noteMarks,
  notesAt,
} from "../../src/features/manuscript/note-marks";

const document: ManuscriptDocument = {
  version: 1,
  blocks: [
    { id: "a", kind: "paragraph", runs: [{ text: "Hello world", marks: [] }] },
    { id: "b", kind: "paragraph", runs: [{ text: "Second line", marks: [] }] },
  ],
};
const range = (blockId: string, from: number, to: number): RangeAnchor => ({
  kind: "range",
  from: { blockId, offset: from },
  to: { blockId, offset: to },
  excerpt: "",
});
const notes: TrackedAnchor[] = [
  { id: "sentence", anchor: range("a", 0, 11) },
  { id: "world", anchor: range("a", 6, 11) },
  { id: "chapter", anchor: { kind: "chapter" } },
  {
    id: "gone",
    anchor: {
      kind: "detached",
      previous: range("b", 0, 6),
      reason: "content-removed",
    },
  },
];
const doc = toEditor(
  document,
  notes.map((note) => ({ stamp: 0, note })),
);
// "Hello world" starts at 1; "Second line" at 14.
const inWorld = 1 + 8;
const inHello = 1 + 2;
const inSecond = 14 + 2;

it("finds the innermost note first where passages nest", () => {
  expect(notesAt(doc, inWorld)).toEqual(["world", "sentence"]);
  expect(notesAt(doc, inHello)).toEqual(["sentence"]);
});

it("marks only passages: chapter and detached notes have no mark", () => {
  expect(notesAt(doc, inSecond)).toEqual([]);
  const state = EditorState.create({ doc, plugins: [noteMarks("hint")] });
  const plugin = state.plugins[0];
  const set = plugin?.props.decorations?.call(plugin, state);
  if (!(set instanceof DecorationSet)) throw new Error("No marks were drawn");
  expect(set.find().map(({ from, to }) => [from, to])).toEqual([
    [1, 12],
    [7, 12],
  ]);
});

it("opens the note under the caret, and none elsewhere", () => {
  const at = (position: number) =>
    EditorState.create({
      doc,
      selection: TextSelection.create(doc, position),
    });
  expect(noteAtSelection(at(inWorld))).toBe("world");
  expect(noteAtSelection(at(inSecond))).toBeUndefined();
});
