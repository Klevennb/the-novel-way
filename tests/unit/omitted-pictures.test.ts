import { describe, expect, test } from "vitest";
import {
  bookAssetIds,
  manuscriptProjection,
  openWritingBook,
  savedWritingBookSchema,
} from "../../src/features/book";
import {
  label,
  omittedKind,
  placed,
} from "../../src/features/book/picture-panel-text";
import {
  countWords,
  documentSchema,
  openAnchoredEditor,
  type AvailablePicture,
  type Block,
  type ManuscriptDocument,
  type OmittedPicture,
  type TrackedAnchor,
} from "../../src/features/manuscript";
import { createTransfer } from "../../src/features/recovery";
import type { AssetMetadata } from "../../src/features/media";
import { richSnapshot } from "./transfer-fixtures";

const SHA = "a".repeat(64);
const described = {
  id: "pic",
  kind: "picture" as const,
  caption: "Harbour at dawn",
  alt: "Fishing boats",
  decorative: false,
  width: "medium" as const,
};
const omitted: OmittedPicture = {
  ...described,
  omitted: {
    name: "harbour.jpg",
    mediaType: "image/jpeg",
    size: 2048,
    width: 640,
    height: 480,
    sha256: SHA,
  },
};
const available: AvailablePicture = { ...described, assetId: "asset" };
const before: Block = {
  id: "p1",
  kind: "paragraph",
  runs: [{ text: "Before", marks: [] }],
};
const document: ManuscriptDocument = {
  version: 1,
  blocks: [
    before,
    omitted,
    { id: "ph", kind: "picture-placeholder", description: "Map" },
  ],
};
const pictureNote: TrackedAnchor = {
  id: "note",
  anchor: { kind: "picture", blockId: "pic" },
};
function asset(sha256: string): AssetMetadata {
  const id = "0f1e2d3c-4b5a-4968-8776-000000000042";
  const size = 2048;
  return {
    id,
    name: "found.jpg",
    addedAt: "2026-12-09T12:00:00.000Z",
    mediaType: "image/jpeg",
    size,
    width: 640,
    height: 480,
    sha256,
    display: { mediaType: "image/jpeg", size, width: 640, height: 480, sha256 },
  };
}
function open() {
  const opened = openAnchoredEditor(structuredClone(document), [pictureNote]);
  if (opened.kind !== "editable") throw new Error(opened.reason);
  return opened.session;
}

describe("the omitted picture source", () => {
  test("a picture has exactly one source and no external references", () => {
    expect(documentSchema.parse(document)).toEqual(document);
    const invalid = [
      { ...omitted, assetId: "asset" },
      described,
      {
        ...omitted,
        omitted: { ...omitted.omitted, url: "https://example.com/a.jpg" },
      },
    ];
    for (const block of invalid)
      expect(
        documentSchema.safeParse({ version: 1, blocks: [block] }).success,
      ).toBe(false);
  });

  test("captions of omitted pictures count exactly like available ones", () => {
    expect(countWords(document)).toBe(
      countWords({ version: 1, blocks: [before, available] }),
    );
    expect(countWords(document)).toBe(4);
  });

  test("only schema 8 and later books hold them; projections keep their captions", async () => {
    const { snapshot } = await richSnapshot();
    const { active } = createTransfer(snapshot, "2026-12-10T08:00:00.000Z");
    expect(openWritingBook(active).kind).toBe("editable");
    expect(bookAssetIds(active.book).size).toBe(0);
    const legacy = structuredClone(active);
    Reflect.deleteProperty(legacy.book, "ideaBoard");
    Reflect.deleteProperty(legacy.book, "mindMaps");
    const transferSchema = structuredClone(legacy);
    Object.assign(transferSchema.book, { schemaVersion: 8 });
    expect(openWritingBook(transferSchema).kind).toBe("editable");
    Object.assign(legacy.book, { schemaVersion: 7 });
    expect(openWritingBook(legacy).kind).toBe("recovery");
    expect(savedWritingBookSchema.safeParse(legacy).success).toBe(false);
    const projected = manuscriptProjection(active.book);
    expect(projected.chapters[0]?.document.blocks).toContainEqual(
      expect.objectContaining({ id: "pic-live", caption: "The old light" }),
    );
    expect(JSON.stringify(projected)).not.toContain("picture-placeholder");
  });
});

describe("editing an omitted picture", () => {
  test("round trips through the editor without gaining a stored reference", () => {
    const editor = open();
    expect(editor.read().document).toEqual(document);
    expect(editor.mediaBlocks()[0]).toEqual(omitted);
    editor.selectMedia("pic");
    expect(editor.selectedMedia()).toEqual(omitted);
  });

  test("details can change while the file stays omitted", () => {
    const editor = open();
    editor.replaceMedia({ ...omitted, caption: "Harbour at noon" });
    expect(editor.read().document.blocks[1]).toEqual({
      ...omitted,
      caption: "Harbour at noon",
    });
  });

  test("reattaching keeps the block identity and its notes; undo restores the omission", () => {
    const editor = open();
    editor.replaceMedia(available);
    const read = editor.read();
    expect(read.document.blocks[1]).toEqual(available);
    expect(read.notes).toEqual([pictureNote]);
    expect(editor.undo()).toBe(true);
    expect(editor.read().document.blocks[1]).toEqual(omitted);
    expect(editor.read().notes).toEqual([pictureNote]);
  });
});

describe("Pictures panel wording", () => {
  test("labels omitted files and describes them for reattachment", () => {
    expect(label(omitted, 0)).toBe(
      "Picture 1: Harbour at dawn (file not included)",
    );
    expect(label(available, 1)).toBe("Picture 2: Harbour at dawn");
    expect(omittedKind(omitted)).toContain("harbour.jpg, 640×480");
  });

  test("reports whether a reattached file matches without matching implicitly", () => {
    expect(placed("replace", omitted, asset(SHA))).toMatch(/same file/);
    expect(placed("replace", omitted, asset("b".repeat(64)))).toMatch(
      /differs/,
    );
    expect(placed("replace", available, asset(SHA))).toBe(
      "Picture file updated.",
    );
    expect(placed("insert", undefined, asset(SHA))).toBe("Picture added.");
  });
});
