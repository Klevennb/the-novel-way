import { describe, expect, test } from "vitest";
import {
  citedIds,
  countWords,
  documentMarkers,
  documentSchema,
  openAnchoredEditor,
  type ManuscriptDocument,
} from "../../src/features/manuscript";
import { resolvePassage } from "../../src/features/manuscript/content";

const text = (value: string) => ({ text: value, marks: [] });
const cite = (id: string, citationId: string) => ({
  kind: "citation" as const,
  id,
  citationId,
});
const footnote = (id: string) => ({
  kind: "footnote" as const,
  id,
  body: `Note ${id}`,
});
const plain: ManuscriptDocument = {
  version: 1,
  blocks: [
    { id: "p1", kind: "paragraph", runs: [text("The tide turned early.")] },
    { id: "p2", kind: "paragraph", runs: [text("Gulls rose.")] },
  ],
};
/** One source cited twice, with a footnote between the two references. */
const cited: ManuscriptDocument = {
  version: 3,
  blocks: [
    {
      id: "p1",
      kind: "paragraph",
      runs: [text("The tide"), cite("r1", "tables"), text(" turned early.")],
    },
    {
      id: "p2",
      kind: "paragraph",
      runs: [
        text("Gulls"),
        footnote("f1"),
        text(" rose."),
        cite("r2", "tables"),
      ],
    },
  ],
};

function open(document: ManuscriptDocument) {
  const opened = openAnchoredEditor(structuredClone(document));
  if (opened.kind !== "editable") throw new Error(opened.reason);
  return opened.session;
}
const at = (blockId: string, offset: number) => ({
  kind: "range" as const,
  from: { blockId, offset },
  to: { blockId, offset },
  excerpt: "",
});
const sequence = (editor: ReturnType<typeof open>) =>
  editor
    .footnotes()
    .map((item) => [
      item.number,
      item.id,
      item.kind === "citation" ? item.citationId : item.body,
    ]);

describe("citation references in the manuscript representation", () => {
  test("version 3 is used exactly when a citation reference is present", () => {
    expect(documentSchema.parse(cited)).toEqual(cited);
    for (const version of [1, 2])
      expect(documentSchema.safeParse({ ...cited, version }).success).toBe(
        false,
      );
    expect(documentSchema.safeParse({ ...plain, version: 3 }).success).toBe(
      false,
    );
  });

  test("malformed references are rejected rather than guessed at", () => {
    const withRuns = (runs: unknown[]) => ({
      version: 3,
      blocks: [{ id: "p1", kind: "paragraph", runs }],
    });
    for (const runs of [
      [cite("r1", "")],
      [cite("", "tables")],
      [{ kind: "citation", id: "r1" }],
      [{ ...cite("r1", "tables"), body: "Extra text" }],
      [{ ...cite("r1", "tables"), title: "Copied details" }],
      [cite("same", "tables"), cite("same", "atlas")],
      [cite("same", "tables"), { ...footnote("same") }],
    ])
      expect(documentSchema.safeParse(withRuns(runs)).success).toBe(false);
  });

  test("references share the footnote sequence and contribute no words", () => {
    expect(
      documentMarkers(cited).map(({ id, number }) => [id, number]),
    ).toEqual([
      ["r1", 1],
      ["f1", 2],
      ["r2", 3],
    ]);
    expect([...citedIds(cited)]).toEqual(["tables"]);
    expect(countWords(cited)).toBe(countWords(plain));
    expect(
      resolvePassage(
        cited,
        { blockId: "p1", offset: 4 },
        { blockId: "p1", offset: 16 },
      )?.text,
    ).toBe("tide turned");
  });
});

describe("citation references in the editor", () => {
  test("documents with references round trip through the editor unchanged", () => {
    expect(open(cited).read().document).toEqual(cited);
  });

  test("citing at the cursor adds its own marker; the same source twice stays distinct", () => {
    const editor = open(plain);
    editor.reveal(at("p1", 8));
    const first = editor.insertCitationReference("tables");
    editor.reveal(at("p2", 5));
    const second = editor.insertCitationReference("tables");
    expect(first).not.toBe(second);
    const { document } = editor.read();
    expect(document.version).toBe(3);
    expect(document.blocks[0]).toEqual({
      id: "p1",
      kind: "paragraph",
      runs: [text("The tide"), cite(first, "tables"), text(" turned early.")],
    });
    expect(sequence(editor)).toEqual([
      [1, first, "tables"],
      [2, second, "tables"],
    ]);
    expect(countWords(document)).toBe(countWords(plain));
    editor.undo();
    editor.undo();
    expect(editor.read().document).toEqual(plain);
    editor.redo();
    expect(sequence(editor)).toEqual([[1, first, "tables"]]);
  });

  test("retargeting or removing one reference leaves the others; undo restores the links", () => {
    const editor = open(cited);
    expect(editor.retargetCitationReference("r1", "tables")).toBe(false);
    expect(editor.retargetCitationReference("r1", "atlas")).toBe(true);
    expect(sequence(editor)).toEqual([
      [1, "r1", "atlas"],
      [2, "f1", "Note f1"],
      [3, "r2", "tables"],
    ]);
    editor.removeCitationReference("r2");
    expect(sequence(editor)).toEqual([
      [1, "r1", "atlas"],
      [2, "f1", "Note f1"],
    ]);
    editor.undo();
    editor.undo();
    expect(editor.read().document).toEqual(cited);
    editor.redo();
    expect(sequence(editor)[0]).toEqual([1, "r1", "atlas"]);
    editor.redo();
    expect(editor.footnotes().map((item) => item.id)).toEqual(["r1", "f1"]);
  });

  test("deleting a passage with a reference is reversible, and splits keep it", () => {
    const editor = open(cited);
    editor.apply({
      kind: "delete",
      from: { blockId: "p1", offset: 0 },
      to: { blockId: "p1", offset: 15 },
    });
    expect(editor.footnotes().map((item) => item.id)).toEqual(["f1", "r2"]);
    editor.undo();
    expect(editor.read().document).toEqual(cited);
    editor.apply({
      kind: "split",
      at: { blockId: "p1", offset: 9 },
      newBlockId: "p1b",
    });
    expect(editor.read().document.blocks[0]).toMatchObject({
      runs: [text("The tide"), cite("r1", "tables")],
    });
    editor.apply({ kind: "merge", leftBlockId: "p1" });
    expect(editor.read().document).toEqual(cited);
  });

  test("footnote and reference commands refuse the other kind of marker", () => {
    const editor = open(cited);
    expect(() => editor.editFootnote("r1", "Text")).toThrow(
      /no longer in the chapter/,
    );
    expect(() => editor.removeFootnote("r1")).toThrow(/no longer/);
    expect(() => editor.retargetCitationReference("f1", "atlas")).toThrow(
      /no longer in the chapter/,
    );
    expect(() => editor.removeCitationReference("f1")).toThrow(/no longer/);
    expect(() => editor.insertCitationReference("")).toThrow(/Choose a/);
    expect(editor.read().document).toEqual(cited);
  });

  test("read-only editors refuse reference changes and keep content", () => {
    const editor = open(cited);
    editor.setEditable(false);
    editor.reveal(at("p1", 3));
    expect(() => editor.insertCitationReference("atlas")).toThrow(
      /Take editing control/,
    );
    expect(() => editor.retargetCitationReference("r1", "atlas")).toThrow(
      /Take editing control/,
    );
    expect(() => editor.removeCitationReference("r1")).toThrow(
      /Take editing control/,
    );
    expect(editor.read().document).toEqual(cited);
  });

  test("copied references get fresh identities but keep their source", () => {
    const editor = open(cited);
    editor.paste({
      version: 3,
      blocks: [{ id: "x", kind: "paragraph", runs: [cite("r1", "tables")] }],
    });
    const references = editor
      .footnotes()
      .filter((item) => item.kind === "citation");
    expect(new Set(references.map((item) => item.id)).size).toBe(3);
    expect(
      references.every(
        (item) => item.kind === "citation" && item.citationId === "tables",
      ),
    ).toBe(true);
  });
});
