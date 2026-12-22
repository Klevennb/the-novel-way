import { describe, expect, test } from "vitest";
import {
  countWords,
  documentMarkers,
  documentSchema,
  openAnchoredEditor,
  type ManuscriptDocument,
  type TrackedAnchor,
} from "../../src/features/manuscript";
import { resolvePassage } from "../../src/features/manuscript/content";
import {
  footnoteBody,
  FootnoteError,
} from "../../src/features/manuscript/footnote-commands";
import { FOOTNOTE_BODY_LIMIT } from "../../src/features/manuscript/validation";

const marker = (id: string, body = `Source ${id}`) => ({
  kind: "footnote" as const,
  id,
  body,
});
const text = (value: string) => ({ text: value, marks: [] });
const plain: ManuscriptDocument = {
  version: 1,
  blocks: [
    { id: "p1", kind: "paragraph", runs: [text("The tide turned early.")] },
    { id: "p2", kind: "paragraph", runs: [text("Gulls rose.")] },
  ],
};
const footnoted: ManuscriptDocument = {
  version: 2,
  blocks: [
    {
      id: "p1",
      kind: "paragraph",
      runs: [text("The tide"), marker("f1"), text(" turned early.")],
    },
    {
      id: "p2",
      kind: "heading",
      level: 2,
      runs: [text("Gulls rose."), marker("f2")],
    },
  ],
};

function open(document: ManuscriptDocument, anchors: TrackedAnchor[] = []) {
  const opened = openAnchoredEditor(structuredClone(document), anchors);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  return opened.session;
}

describe("footnotes in the manuscript representation", () => {
  test("version 2 is used exactly when a footnote is present", () => {
    expect(documentSchema.parse(plain)).toEqual(plain);
    expect(documentSchema.parse(footnoted)).toEqual(footnoted);
    expect(documentSchema.safeParse({ ...plain, version: 2 }).success).toBe(
      false,
    );
    expect(documentSchema.safeParse({ ...footnoted, version: 1 }).success).toBe(
      false,
    );
  });

  test("malformed markers and unknown inline content are rejected", () => {
    const withRuns = (runs: unknown[]) => ({
      version: 2,
      blocks: [{ id: "p1", kind: "paragraph", runs }],
    });
    for (const runs of [
      [marker("f1", "")],
      [marker("f1", "   ")],
      [marker("f1", " untrimmed")],
      [marker("f1", "x".repeat(FOOTNOTE_BODY_LIMIT + 1))],
      [marker("f1"), marker("f1")],
      [{ ...marker("f1"), marks: [] }],
      [{ kind: "footnote", id: "", body: "Empty identity" }],
      [{ kind: "citation", id: "c1", body: "Later work" }],
    ])
      expect(documentSchema.safeParse(withRuns(runs)).success).toBe(false);
    expect(
      documentSchema.safeParse({
        version: 2,
        blocks: [
          { id: "p1", kind: "paragraph", runs: [marker("same")] },
          { id: "p2", kind: "paragraph", runs: [marker("same")] },
        ],
      }).success,
    ).toBe(false);
  });

  test("markers and footnote text never count as words", () => {
    expect(countWords(footnoted)).toBe(countWords(plain));
    // A marker inside a word leaves the word whole.
    const inWord: ManuscriptDocument = {
      version: 2,
      blocks: [
        {
          id: "p1",
          kind: "paragraph",
          runs: [text("har"), marker("f1", "Many words here"), text("bour")],
        },
      ],
    };
    expect(countWords(inWord)).toBe(1);
  });

  test("footnotes are numbered from 1 in reading order", () => {
    expect(
      documentMarkers(footnoted).map(({ id, number }) => [id, number]),
    ).toEqual([
      ["f1", 1],
      ["f2", 2],
    ]);
  });

  test("passage offsets count one position per marker and exclude its text", () => {
    // "The tide" is 8 positions, the marker the ninth.
    expect(
      resolvePassage(
        footnoted,
        { blockId: "p1", offset: 4 },
        { blockId: "p1", offset: 16 },
      ),
    ).toEqual({
      text: "tide turned",
      hasContent: true,
      context: { before: "The ", after: " early." },
    });
    expect(
      resolvePassage(
        footnoted,
        { blockId: "p1", offset: 8 },
        { blockId: "p1", offset: 9 },
      )?.hasContent,
    ).toBe(false);
    expect(
      resolvePassage(
        footnoted,
        { blockId: "p1", offset: 0 },
        { blockId: "p1", offset: 24 },
      ),
    ).toBeUndefined();
  });

  test("footnote text is normalized and blank or oversized text is refused", () => {
    expect(footnoteBody("  Line one\r\nLine two  ")).toBe("Line one\nLine two");
    expect(() => footnoteBody(" \n ")).toThrow(FootnoteError);
    expect(() => footnoteBody("x".repeat(FOOTNOTE_BODY_LIMIT + 1))).toThrow(
      /limited/,
    );
  });
});

describe("footnotes in the editor", () => {
  test("documents round trip through the editor unchanged", () => {
    expect(open(footnoted).read().document).toEqual(footnoted);
    expect(open(plain).read().document).toEqual(plain);
  });

  test("insertion keeps the selected prose and places the marker after it", () => {
    const editor = open(plain);
    editor.reveal({
      kind: "range",
      from: { blockId: "p1", offset: 4 },
      to: { blockId: "p1", offset: 8 },
      excerpt: "tide",
    });
    const id = editor.insertFootnote("  Harbour tables, 1931  ");
    const { document } = editor.read();
    expect(document.version).toBe(2);
    expect(document.blocks[0]).toEqual({
      id: "p1",
      kind: "paragraph",
      runs: [
        text("The tide"),
        marker(id, "Harbour tables, 1931"),
        text(" turned early."),
      ],
    });
    expect(countWords(document)).toBe(countWords(plain));
    // Undo removes the marker in one step; the chapter returns to version 1.
    editor.undo();
    expect(editor.read().document).toEqual(plain);
  });

  test("insertion before an existing marker renumbers without changing identity", () => {
    const editor = open(footnoted);
    editor.reveal({
      kind: "range",
      from: { blockId: "p1", offset: 0 },
      to: { blockId: "p1", offset: 3 },
      excerpt: "The",
    });
    const id = editor.insertFootnote("First now");
    expect(
      editor.footnotes().map(({ id: item, number }) => [item, number]),
    ).toEqual([
      [id, 1],
      ["f1", 2],
      ["f2", 3],
    ]);
    expect(editor.footnotes()[1]).toMatchObject({ body: "Source f1" });
  });

  test("editing keeps identity; removal and passage deletion undo with the footnote intact", () => {
    const editor = open(footnoted);
    expect(editor.editFootnote("f1", "Source f1")).toBe(false);
    expect(editor.editFootnote("f1", "Revised source")).toBe(true);
    expect(editor.footnotes()[0]).toEqual({
      id: "f1",
      kind: "footnote",
      body: "Revised source",
      number: 1,
      label: "1",
    });
    editor.removeFootnote("f1");
    expect(editor.footnotes().map((item) => item.id)).toEqual(["f2"]);
    editor.undo();
    expect(editor.footnotes()[0]).toEqual({
      id: "f1",
      kind: "footnote",
      body: "Revised source",
      number: 1,
      label: "1",
    });
    editor.apply({
      kind: "delete",
      from: { blockId: "p1", offset: 0 },
      to: { blockId: "p1", offset: 15 },
    });
    expect(editor.footnotes().map((item) => item.id)).toEqual(["f2"]);
    editor.undo();
    editor.redo();
    editor.undo();
    expect(editor.footnotes().map((item) => item.id)).toEqual(["f1", "f2"]);
    expect(editor.footnotes()[0]).toMatchObject({ body: "Revised source" });
    expect(() => editor.editFootnote("missing", "Text")).toThrow(
      /no longer in the chapter/,
    );
  });

  test("paragraph splits and joins keep markers and their text", () => {
    const editor = open(footnoted);
    editor.apply({
      kind: "split",
      at: { blockId: "p1", offset: 9 },
      newBlockId: "p1b",
    });
    let blocks = editor.read().document.blocks;
    expect(blocks.map((block) => block.id)).toEqual(["p1", "p1b", "p2"]);
    expect(blocks[0]).toMatchObject({
      runs: [text("The tide"), marker("f1")],
    });
    editor.apply({ kind: "merge", leftBlockId: "p1" });
    blocks = editor.read().document.blocks;
    expect(blocks[0]).toEqual(footnoted.blocks[0]);
    expect(editor.read().document).toEqual(footnoted);
  });

  test("passage notes keep their text when a marker is inserted inside them", () => {
    const anchor: TrackedAnchor = {
      id: "note",
      anchor: {
        kind: "range",
        from: { blockId: "p1", offset: 0 },
        to: { blockId: "p1", offset: 8 },
        excerpt: "The tide",
        context: { before: "", after: " turned early." },
      },
    };
    const editor = open(plain, [anchor]);
    editor.reveal({
      kind: "range",
      from: { blockId: "p1", offset: 3 },
      to: { blockId: "p1", offset: 3 },
      excerpt: "",
    });
    editor.insertFootnote("Inside the passage");
    const [note] = editor.read().notes;
    expect(note?.anchor).toMatchObject({
      kind: "range",
      from: { blockId: "p1", offset: 0 },
      to: { blockId: "p1", offset: 9 },
      excerpt: "The tide",
    });
  });

  test("copied markers get fresh identities so each footnote stays distinct", () => {
    const editor = open(footnoted);
    editor.paste({
      version: 2,
      blocks: [{ id: "x", kind: "paragraph", runs: [marker("f1", "Copy")] }],
    });
    const ids = editor.footnotes().map((item) => item.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toContain("f1");
    expect(documentSchema.safeParse(editor.read().document).success).toBe(true);
  });

  test("read-only editors refuse footnote changes and keep content", () => {
    const editor = open(footnoted);
    editor.setEditable(false);
    expect(editor.canInsertFootnote()).toBe(false);
    expect(() => editor.insertFootnote("Blocked")).toThrow(
      /Take editing control/,
    );
    expect(() => editor.editFootnote("f1", "Blocked")).toThrow(
      /Take editing control/,
    );
    expect(() => editor.removeFootnote("f1")).toThrow(/Take editing control/);
    expect(editor.read().document).toEqual(footnoted);
  });

  test("a marker cannot be placed on a selected picture", () => {
    const editor = open({
      version: 1,
      blocks: [
        {
          id: "pic",
          kind: "picture-placeholder",
          description: "A chart",
        },
      ],
    });
    editor.selectMedia("pic");
    expect(editor.canInsertFootnote()).toBe(false);
    expect(() => editor.insertFootnote("Nowhere")).toThrow(/Place the cursor/);
  });
});
