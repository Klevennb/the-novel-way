import { expect, it } from "vitest";
import { openEditor } from "../../src/features/manuscript";
import {
  manuscriptFixture,
  noteFixture,
} from "../../experiments/fixtures/manuscript";

it.each([
  { version: 2, blocks: [] },
  { version: 1, blocks: [{ kind: "unknown", id: "x", payload: "Keep me" }] },
  {
    version: 1,
    blocks: [
      {
        kind: "paragraph",
        id: "p",
        runs: [{ text: "Keep me", marks: ["unknown"] }],
      },
    ],
  },
  {
    ...manuscriptFixture,
    blocks: [manuscriptFixture.blocks[0], manuscriptFixture.blocks[0]],
  },
  null,
])("preserves unsupported input exactly for recovery", (raw) => {
  const before = structuredClone(raw);
  const result = openEditor(raw, noteFixture);
  expect(result.kind).toBe("read-only");
  if (result.kind !== "read-only") throw new Error("Unsafe editable content");
  expect(result.raw).toEqual(before);
  expect(result.rawNotes).toEqual(noteFixture);
  expect(raw).toEqual(before);
});

it("rejects invalid note references while preserving note bodies", () => {
  const notes = [
    {
      id: "n",
      body: "Keep me",
      anchor: {
        kind: "range",
        from: { blockId: "missing", offset: 0 },
        to: { blockId: "missing", offset: 1 },
        excerpt: "x",
      },
    },
  ];
  const result = openEditor(manuscriptFixture, notes);
  expect(result.kind).toBe("read-only");
  if (result.kind === "read-only") expect(result.rawNotes).toEqual(notes);
});

it("preserves existing detached notes and chapter notes unchanged during partial deletion", () => {
  const notes = [
    ...noteFixture,
    {
      id: "chapter",
      body: "Private chapter note",
      anchor: { kind: "chapter" },
    },
  ];
  const opened = openEditor(manuscriptFixture, notes);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  opened.session.apply({
    kind: "delete",
    from: { blockId: "opening", offset: 9 },
    to: { blockId: "opening", offset: 11 },
  });
  expect(opened.session.read().notes[0]?.anchor).toEqual({
    kind: "range",
    from: { blockId: "opening", offset: 6 },
    to: { blockId: "opening", offset: 9 },
    // Partial deletion shortens the passage and refreshes its private excerpt.
    excerpt: "wor",
    context: { before: "Hello ", after: "" },
  });
  expect(opened.session.read().notes.slice(1)).toEqual(notes.slice(1));
});

it("detaches a picture note on removal and restores its attachment on undo", () => {
  const opened = openEditor(manuscriptFixture, noteFixture);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  opened.session.apply({ kind: "remove-block", blockId: "picture" });
  expect(opened.session.read().notes[1]?.anchor.kind).toBe("detached");
  opened.session.undo();
  expect(opened.session.read()).toEqual({
    document: manuscriptFixture,
    notes: noteFixture,
  });
});

it("rejects invalid editing commands without changing content or notes", () => {
  const opened = openEditor(manuscriptFixture, noteFixture);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  expect(() =>
    opened.session.apply({
      kind: "split",
      at: { blockId: "opening", offset: 2 },
      newBlockId: "opening",
    }),
  ).toThrow("unique");
  expect(() =>
    opened.session.apply({ kind: "merge", leftBlockId: "missing" }),
  ).toThrow("does not exist");
  expect(() =>
    opened.session.apply({
      kind: "insert",
      at: { blockId: "opening", offset: -1 },
      text: "x",
    }),
  ).toThrow("position");
  expect(() =>
    opened.session.apply({
      kind: "delete",
      from: { blockId: "opening", offset: 9 },
      to: { blockId: "opening", offset: 2 },
    }),
  ).toThrow("reversed");
  expect(opened.session.read()).toEqual({
    document: manuscriptFixture,
    notes: noteFixture,
  });
});

it("supports an empty chapter and preserves notes with invalid ranges for recovery", () => {
  const empty = openEditor({ version: 1, blocks: [] });
  if (empty.kind !== "editable") throw new Error(empty.reason);
  expect(empty.session.read().document.blocks).toEqual([]);
  expect(empty.session.undo()).toBe(false);
  const invalidNotes = [
    {
      id: "n",
      body: "Keep me",
      anchor: {
        kind: "range",
        from: { blockId: "opening", offset: 9 },
        to: { blockId: "opening", offset: 2 },
        excerpt: "world",
      },
    },
  ];
  expect(openEditor(manuscriptFixture, invalidNotes).kind).toBe("read-only");
  expect(
    openEditor(manuscriptFixture, [
      {
        id: "n",
        body: "Keep me",
        anchor: { kind: "picture", blockId: "opening" },
      },
    ]).kind,
  ).toBe("read-only");
  expect(openEditor(manuscriptFixture, [{ id: "n", body: 123 }]).kind).toBe(
    "read-only",
  );
});
