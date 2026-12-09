import { expect, it } from "vitest";
import {
  openAnchoredEditor,
  type ManuscriptDocument,
  type RangeAnchor,
  type TrackedAnchor,
} from "../../src/features/manuscript";
import { resolvePassage } from "../../src/features/manuscript/content";
import { toEditor } from "../../src/features/manuscript/conversion";
import { selectionAnchor } from "../../src/features/manuscript/anchors";
import {
  excerptOf,
  PASSAGE_EXCERPT_LIMIT,
} from "../../src/features/manuscript/passage-text";

const document: ManuscriptDocument = {
  version: 1,
  blocks: [
    { id: "a", kind: "paragraph", runs: [{ text: "Hello world", marks: [] }] },
    { id: "break", kind: "scene-break" },
    { id: "b", kind: "paragraph", runs: [] },
    {
      id: "c",
      kind: "paragraph",
      runs: [
        { text: "Second ", marks: [] },
        { text: "café 🙂", marks: ["italic"] },
        { text: " line", marks: [] },
      ],
    },
  ],
};
const range = (
  from: [string, number],
  to: [string, number],
  excerpt: string,
  context = { before: "", after: "" },
): RangeAnchor => ({
  kind: "range",
  from: { blockId: from[0], offset: from[1] },
  to: { blockId: to[0], offset: to[1] },
  excerpt,
  context,
});
const world = range(["a", 6], ["a", 11], "world", {
  before: "Hello ",
  after: "",
});

function editor(anchors: TrackedAnchor[] = [], source = document) {
  const opened = openAnchoredEditor(source, anchors);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  return opened.session;
}
const anchorOf = (session: ReturnType<typeof editor>, id: string) =>
  session.read().notes.find((note) => note.id === id)?.anchor;

it("describes cross-block selections exactly as canonical content resolves them", () => {
  const session = editor();
  session.reveal(range(["a", 6], ["c", 11], ""));
  const anchor = session.selectionAnchor();
  const canonical = resolvePassage(
    document,
    { blockId: "a", offset: 6 },
    { blockId: "c", offset: 11 },
  );
  expect(anchor).toEqual(
    range(["a", 6], ["c", 11], "world\n\nSecond café", {
      before: "Hello ",
      after: " 🙂 line",
    }),
  );
  expect(canonical?.text).toBe(anchor?.excerpt);
  expect(canonical?.context).toEqual(anchor?.context);
  expect(canonical?.hasContent).toBe(true);
});

it("bounds long excerpts without splitting characters and rejects selections without text", () => {
  const long = "🙂".repeat(PASSAGE_EXCERPT_LIMIT + 10);
  const bounded = excerptOf(long);
  expect(Array.from(bounded)).toHaveLength(PASSAGE_EXCERPT_LIMIT);
  expect(bounded).toContain("…");
  expect(bounded.replace("…", "")).toMatch(/^(🙂)+$/u);
  const session = editor();
  session.reveal(range(["a", 3], ["a", 3], ""));
  expect(session.selectionAnchor()).toBeUndefined();
  // Only the empty paragraph and block boundaries are selected.
  session.reveal(range(["a", 11], ["b", 0], ""));
  expect(session.selectionAnchor()).toBeUndefined();
  expect(
    resolvePassage(
      document,
      { blockId: "a", offset: 11 },
      { blockId: "b", offset: 0 },
    )?.hasContent,
  ).toBe(false);
});

it("narrows whole-document and scene-break selections to the text they cover", () => {
  const doc = toEditor(document);
  const all = selectionAnchor(doc, 0, doc.content.size);
  expect(all?.from).toEqual({ blockId: "a", offset: 0 });
  expect(all?.to).toEqual({ blockId: "c", offset: 19 });
  // From the scene-break boundary to the end of the empty paragraph.
  const breakStart = doc.child(0).nodeSize;
  expect(selectionAnchor(doc, breakStart, breakStart + 4)).toBeUndefined();
});

it("maps several notes through insertion, formatting, splitting and merging", () => {
  const session = editor([
    { id: "world", anchor: world },
    { id: "second", anchor: range(["c", 0], ["c", 6], "Second") },
    { id: "chapter", anchor: { kind: "chapter" } },
  ]);
  session.apply({ kind: "insert", at: { blockId: "a", offset: 8 }, text: "!" });
  expect(anchorOf(session, "world")).toEqual(
    range(["a", 6], ["a", 12], "wo!rld", { before: "Hello ", after: "" }),
  );
  session.reveal(range(["a", 0], ["a", 12], ""));
  session.format("bold");
  session.format("heading", 1);
  expect(anchorOf(session, "world")).toEqual(
    range(["a", 6], ["a", 12], "wo!rld", { before: "Hello ", after: "" }),
  );
  session.apply({
    kind: "split",
    at: { blockId: "a", offset: 8 },
    newBlockId: "a2",
  });
  expect(anchorOf(session, "world")).toEqual(
    range(["a", 6], ["a2", 4], "wo\n!rld", { before: "Hello ", after: "" }),
  );
  session.apply({ kind: "merge", leftBlockId: "a" });
  expect(anchorOf(session, "world")?.kind).toBe("range");
  expect(anchorOf(session, "second")).toEqual(
    range(["c", 0], ["c", 6], "Second", { before: "", after: " café 🙂 line" }),
  );
  expect(anchorOf(session, "chapter")).toEqual({ kind: "chapter" });
});

it("keeps notes placed after an edit when that edit is undone and redone", () => {
  const session = editor();
  session.apply({
    kind: "insert",
    at: { blockId: "c", offset: 0 },
    text: "New ",
  });
  // The note is placed after the insertion, outside editor history.
  const placed = range(["c", 4], ["c", 10], "Second", {
    before: "New ",
    after: " café 🙂 line",
  });
  session.placeNotes([{ id: "later", anchor: placed }]);
  expect(session.controls().canUndo).toBe(true);
  session.undo();
  expect(anchorOf(session, "later")).toEqual(
    range(["c", 0], ["c", 6], "Second", { before: "", after: " café 🙂 line" }),
  );
  session.redo();
  expect(anchorOf(session, "later")).toEqual(placed);
});

it("restores a deleted passage on undo but never reverses an explicit reattachment", () => {
  const session = editor([{ id: "world", anchor: world }]);
  session.apply({
    kind: "delete",
    from: { blockId: "a", offset: 5 },
    to: { blockId: "a", offset: 11 },
  });
  expect(anchorOf(session, "world")).toEqual({
    kind: "detached",
    previous: world,
    reason: "content-removed",
  });
  session.undo();
  expect(anchorOf(session, "world")).toEqual(world);
  session.redo();
  const reattached = range(["c", 0], ["c", 6], "Second", {
    before: "",
    after: " café 🙂 line",
  });
  session.placeNotes([{ id: "world", anchor: reattached }]);
  session.undo();
  expect(session.read().document).toEqual(document);
  expect(anchorOf(session, "world")).toEqual(reattached);
});

it("drops anchors for notes removed outside the editor, even through undo", () => {
  const session = editor([
    { id: "world", anchor: world },
    { id: "second", anchor: range(["c", 0], ["c", 6], "Second") },
  ]);
  session.apply({ kind: "insert", at: { blockId: "a", offset: 0 }, text: "X" });
  session.placeNotes(
    session.read().notes.filter((note) => note.id === "second"),
  );
  session.undo();
  expect(session.read().notes.map((note) => note.id)).toEqual(["second"]);
});

it("treats identical anchors as already placed", () => {
  const session = editor([{ id: "world", anchor: world }]);
  session.apply({ kind: "insert", at: { blockId: "a", offset: 0 }, text: "X" });
  const mapped = session.read().notes;
  // Validated copies may reorder keys; they must not count as new placements.
  session.placeNotes(
    mapped.map(({ id, anchor }) => ({
      anchor: Object.fromEntries(
        Object.entries(anchor).reverse(),
      ) as typeof anchor,
      id,
    })),
  );
  session.undo();
  expect(anchorOf(session, "world")).toEqual(world);
});

it("rejects anchors that do not resolve and never reveals a missing passage", () => {
  expect(
    openAnchoredEditor(document, [
      { id: "bad", anchor: range(["a", 4], ["a", 2], "") },
    ]).kind,
  ).toBe("read-only");
  const session = editor();
  expect(() => session.reveal(range(["gone", 0], ["gone", 1], "x"))).toThrow(
    "not in the document",
  );
  expect(() =>
    session.placeNotes([
      { id: "bad", anchor: range(["gone", 0], ["gone", 1], "x") },
    ]),
  ).toThrow("not in the document");
  expect(session.read().notes).toEqual([]);
});
