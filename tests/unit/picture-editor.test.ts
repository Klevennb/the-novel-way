import { describe, expect, it, test } from "vitest";
import { uploadFailure } from "../../src/features/book/picture-upload-dialog";
import { PictureRejectedError } from "../../src/features/media";
import {
  openAnchoredEditor,
  type ManuscriptDocument,
  type PictureBlock,
  type TrackedAnchor,
} from "../../src/features/manuscript";

const picture: PictureBlock = {
  id: "pic",
  kind: "picture",
  assetId: "asset-harbour",
  caption: "",
  alt: "A harbour at dawn",
  decorative: false,
  width: "medium",
};
const document: ManuscriptDocument = {
  version: 1,
  blocks: [
    { id: "p1", kind: "paragraph", runs: [{ text: "Hello world", marks: [] }] },
    picture,
    { id: "p2", kind: "paragraph", runs: [{ text: "Second", marks: [] }] },
    { id: "ph", kind: "picture-placeholder", description: "A map" },
  ],
};
const passage: TrackedAnchor = {
  id: "passage-note",
  anchor: {
    kind: "range",
    from: { blockId: "p2", offset: 0 },
    to: { blockId: "p2", offset: 6 },
    excerpt: "Second",
    context: { before: "", after: "" },
  },
};
const pictureNote: TrackedAnchor = {
  id: "picture-note",
  anchor: { kind: "picture", blockId: "pic" },
};

function open(anchors: TrackedAnchor[] = [passage, pictureNote]) {
  const opened = openAnchoredEditor(structuredClone(document), anchors);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  return opened.session;
}
const order = (editor: ReturnType<typeof open>) =>
  editor.read().document.blocks.map((block) => block.id);

test("lists and selects pictures and placeholders without changing content", () => {
  const editor = open();
  expect(editor.mediaBlocks()).toEqual([
    document.blocks[1],
    document.blocks[3],
  ]);
  expect(editor.selectedMedia()).toBeUndefined();
  editor.selectMedia("pic");
  expect(editor.selectedMedia()).toEqual(picture);
  expect(editor.selectedPictureAnchor()).toEqual({
    kind: "picture",
    blockId: "pic",
  });
  expect(editor.selectionAnchor()).toBeUndefined();
  editor.selectMedia("ph");
  // Notes attach to pictures only; a placeholder is not a target.
  expect(editor.selectedPictureAnchor()).toBeUndefined();
  expect(() => editor.selectMedia("p1")).toThrow(/no longer in the chapter/);
  expect(editor.read().document).toEqual(document);
  editor.reveal({ kind: "picture", blockId: "pic" });
  expect(editor.selectedMedia()?.id).toBe("pic");
});

test("inserts after the selected block as one undoable step", () => {
  const editor = open();
  editor.reveal(passage.anchor.kind === "range" ? passage.anchor : never());
  editor.insertMedia({
    id: "new",
    kind: "picture-placeholder",
    description: "",
  });
  expect(order(editor)).toEqual(["p1", "pic", "p2", "new", "ph"]);
  expect(editor.selectedMedia()?.id).toBe("new");
  expect(() => editor.insertMedia({ ...picture, id: "new" })).toThrow(
    /already exists/,
  );
  expect(() =>
    editor.insertMedia({ ...picture, id: "bad", width: "huge" as "full" }),
  ).toThrow();
  editor.undo();
  expect(order(editor)).toEqual(["p1", "pic", "p2", "ph"]);
  editor.redo();
  expect(order(editor)).toEqual(["p1", "pic", "p2", "new", "ph"]);
});

test("replaces details and fills placeholders while keeping identities and notes", () => {
  const editor = open();
  editor.replaceMedia({ ...picture, caption: "Dawn tide", width: "full" });
  editor.replaceMedia({
    ...picture,
    id: "ph",
    assetId: "asset-map",
    alt: "",
    decorative: true,
  });
  const { document: next, notes } = editor.read();
  expect(next.blocks[1]).toEqual({
    ...picture,
    caption: "Dawn tide",
    width: "full",
  });
  expect(next.blocks[3]).toMatchObject({ id: "ph", kind: "picture" });
  expect(notes).toEqual([passage, pictureNote]);
  expect(() => editor.replaceMedia({ ...picture, id: "p1" })).toThrow(
    /no longer in the chapter/,
  );
  editor.undo();
  expect(editor.read().document.blocks[3]).toEqual(document.blocks[3]);
  editor.undo();
  expect(editor.read().document).toEqual(document);
});

test("moves only the picture, so neighbouring passages and picture notes stay attached", () => {
  const editor = open();
  expect(editor.moveMedia("pic", 1)).toBe(true);
  expect(order(editor)).toEqual(["p1", "p2", "pic", "ph"]);
  expect(editor.moveMedia("ph", 1)).toBe(false);
  expect(editor.moveMedia("pic", -1)).toBe(true);
  expect(editor.moveMedia("pic", -1)).toBe(true);
  expect(order(editor)).toEqual(["pic", "p1", "p2", "ph"]);
  expect(editor.moveMedia("pic", -1)).toBe(false);
  expect(editor.selectedMedia()?.id).toBe("pic");
  expect(editor.read().notes).toEqual([passage, pictureNote]);
  editor.undo();
  editor.undo();
  editor.undo();
  expect(editor.read().document).toEqual(document);
});

test("removal detaches picture notes; undo and redo restore the relationship", () => {
  const editor = open();
  editor.removeMedia("pic");
  expect(order(editor)).toEqual(["p1", "p2", "ph"]);
  expect(editor.read().notes).toEqual([
    passage,
    {
      id: "picture-note",
      anchor: {
        kind: "detached",
        previous: { kind: "picture", blockId: "pic" },
        reason: "content-removed",
      },
    },
  ]);
  editor.undo();
  expect(editor.read()).toEqual({
    document,
    notes: [passage, pictureNote],
  });
  editor.redo();
  expect(editor.read().notes[1]?.anchor.kind).toBe("detached");
  // A note placed after the removal is mapped through undo, not dropped.
  const later: TrackedAnchor = {
    id: "later",
    anchor: { ...passage.anchor },
  };
  editor.placeNotes([...editor.read().notes, later]);
  editor.undo();
  expect(editor.read().notes).toEqual([passage, pictureNote, later]);
});

test("placement refuses a picture attachment to a placeholder or prose", () => {
  const editor = open();
  expect(() =>
    editor.placeNotes([
      { id: "n", anchor: { kind: "picture", blockId: "ph" } },
    ]),
  ).toThrow(/must reference a picture/);
  expect(
    openAnchoredEditor(document, [
      { id: "n", anchor: { kind: "picture", blockId: "p1" } },
    ]).kind,
  ).toBe("read-only");
});

test("read-only views refuse picture edits but still navigate", () => {
  const editor = open();
  editor.setEditable(false);
  expect(() =>
    editor.insertMedia({
      id: "x",
      kind: "picture-placeholder",
      description: "",
    }),
  ).toThrow(/read-only/);
  expect(() => editor.removeMedia("pic")).toThrow(/read-only/);
  expect(() => editor.moveMedia("pic", 1)).toThrow(/read-only/);
  editor.selectMedia("pic");
  expect(editor.selectedMedia()?.id).toBe("pic");
  expect(editor.read().document).toEqual(document);
});

function never(): never {
  throw new Error("Fixture changed");
}

describe("upload failure messages", () => {
  it("recognises quota failures wrapped by the storage layer", () => {
    const quota = new DOMException("full", "QuotaExceededError");
    const wrapped = Object.assign(new Error("Transaction failed"), {
      name: "AbortError",
      inner: quota,
    });
    expect(uploadFailure(quota)).toMatch(/Not enough browser storage/);
    expect(uploadFailure(wrapped)).toMatch(/Not enough browser storage/);
    expect(
      uploadFailure(
        new Error("outer", { cause: { name: "QuotaExceededError" } }),
      ),
    ).toMatch(/Not enough browser storage/);
  });

  it("passes rejection reasons through and keeps other failures generic", () => {
    expect(uploadFailure(new PictureRejectedError("Too large."))).toBe(
      "Too large.",
    );
    expect(uploadFailure(new Error("disk"))).toMatch(/could not be stored/);
    expect(uploadFailure("odd")).toMatch(/could not be stored/);
  });
});
