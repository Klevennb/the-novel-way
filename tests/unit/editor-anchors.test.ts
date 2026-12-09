import { expect, it } from "vitest";
import { openEditor } from "../../src/features/manuscript/index";

const document = {
  version: 1,
  blocks: [
    { id: "p", kind: "paragraph", runs: [{ text: "Hello world", marks: [] }] },
  ],
};
const note = {
  id: "note-1",
  body: "Keep this thought",
  anchor: {
    kind: "range",
    from: { blockId: "p", offset: 6 },
    to: { blockId: "p", offset: 11 },
    excerpt: "world",
  },
};

it("moves a passage note when text is inserted before its passage", () => {
  const opened = openEditor(document, [note]);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  opened.session.apply({
    kind: "insert",
    at: { blockId: "p", offset: 0 },
    text: "Dear ",
  });
  expect(opened.session.read().notes).toEqual([
    {
      ...note,
      anchor: {
        ...note.anchor,
        from: { blockId: "p", offset: 11 },
        to: { blockId: "p", offset: 16 },
        context: { before: "Dear Hello ", after: "" },
      },
    },
  ]);
});

it("detaches a removed passage without losing the note and restores it on undo", () => {
  const opened = openEditor(document, [note]);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  opened.session.apply({
    kind: "delete",
    from: { blockId: "p", offset: 6 },
    to: { blockId: "p", offset: 11 },
  });
  expect(opened.session.read().notes).toEqual([
    {
      ...note,
      anchor: {
        kind: "detached",
        previous: note.anchor,
        reason: "content-removed",
      },
    },
  ]);
  expect(opened.session.undo()).toBe(true);
  expect(opened.session.read()).toEqual({ document, notes: [note] });
  expect(opened.session.redo()).toBe(true);
  expect(opened.session.read().notes[0]?.anchor.kind).toBe("detached");
});

it("keeps a cross-block passage attached through splitting and merging", () => {
  const opened = openEditor(document, [note]);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  opened.session.apply({
    kind: "split",
    at: { blockId: "p", offset: 8 },
    newBlockId: "right",
  });
  expect(opened.session.read().notes[0]?.anchor).toEqual({
    kind: "range",
    from: { blockId: "p", offset: 6 },
    to: { blockId: "right", offset: 3 },
    // The split passage spans two blocks; its excerpt shows the boundary.
    excerpt: "wo\nrld",
    context: { before: "Hello ", after: "" },
  });
  opened.session.apply({ kind: "merge", leftBlockId: "p" });
  expect(opened.session.read()).toEqual({
    document,
    notes: [
      {
        ...note,
        anchor: { ...note.anchor, context: { before: "Hello ", after: "" } },
      },
    ],
  });
  opened.session.undo();
  expect(
    opened.session.read().document.blocks.map((block) => block.id),
  ).toEqual(["p", "right"]);
});
