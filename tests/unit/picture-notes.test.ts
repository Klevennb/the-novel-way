import { expect, test } from "vitest";
import {
  bookAssetIds,
  createWritingBook,
  manuscriptProjection,
  openWritingBook,
  WritingSession,
  type SavedWritingBook,
  type WritingBook,
} from "../../src/features/book";
import type {
  ManuscriptDocument,
  PictureBlock,
} from "../../src/features/manuscript/content";

const picture: PictureBlock = {
  id: "pic",
  kind: "picture",
  assetId: "0f1e2d3c-4b5a-4968-8776-000000000001",
  caption: "Harbour at dawn",
  alt: "Fishing boats leaving a stone harbour",
  decorative: false,
  width: "medium",
};
const pictureAnchor = { kind: "picture", blockId: "pic" } as const;

function fixture() {
  let sequence = 0;
  const ports = {
    id: () => `picture-${++sequence}`,
    now: () => "2026-12-09T12:00:00.000Z",
  };
  let saved: SavedWritingBook = {
    revision: 0,
    book: createWritingBook("UTC", ports),
  };
  const repository = {
    load: async () => structuredClone(saved),
    create: async (book: WritingBook) => (saved = { revision: 0, book }),
    save: async (revision: number, book: WritingBook) =>
      (saved = structuredClone({ revision: revision + 1, book })),
  };
  const session = new WritingSession(saved, repository, ports);
  const paragraphId = session.activeChapter.document.blocks[0]?.id ?? "";
  const withBlocks = (...blocks: ManuscriptDocument["blocks"]) => ({
    version: 1 as const,
    blocks: [
      {
        id: paragraphId,
        kind: "paragraph" as const,
        runs: [{ text: "Hello", marks: [] }],
      },
      ...blocks,
    ],
  });
  return { session, withBlocks, committed: () => saved };
}

test("pictures and captions commit with dated activity; placeholders count nothing", async () => {
  const { session, withBlocks, committed } = fixture();
  session.editDocument(
    withBlocks(picture, {
      id: "ph",
      kind: "picture-placeholder",
      description: "A map of the coast goes here",
    }),
  );
  await session.flush();
  expect(committed().book.activity.at(-1)).toMatchObject({
    before: 0,
    after: 4, // "Hello" plus the three caption words.
    kind: "writing",
  });
  session.editDocument(withBlocks({ ...picture, caption: "Harbour" }));
  expect(session.state.book.activity.at(-1)).toMatchObject({
    before: 4,
    after: 2,
  });
  const [chapter] = manuscriptProjection({
    ...session.state.book,
    chapter: {
      ...session.activeChapter,
      document: withBlocks(picture, {
        id: "ph",
        kind: "picture-placeholder",
        description: "Never shown to readers",
      }),
    },
  }).chapters;
  expect(chapter?.document.blocks.map((block) => block.kind)).toEqual([
    "paragraph",
    "picture",
  ]);
  expect(JSON.stringify(chapter)).not.toContain("Never shown to readers");
});

test("a picture needs alt text unless it is marked decorative", () => {
  const { session, withBlocks } = fixture();
  const before = session.state;
  for (const alt of ["", "   "])
    expect(() => session.editDocument(withBlocks({ ...picture, alt }))).toThrow(
      /alt text or must be marked decorative/,
    );
  expect(session.state).toEqual(before);
  session.editDocument(withBlocks({ ...picture, alt: "", decorative: true }));
  expect(session.activeChapter.document.blocks[1]).toMatchObject({
    decorative: true,
  });
});

test("picture notes attach, move, detach on removal and reattach explicitly", () => {
  const { session, withBlocks } = fixture();
  session.editDocument(
    withBlocks(picture, {
      id: "ph",
      kind: "picture-placeholder",
      description: "",
    }),
  );
  expect(() =>
    session.addPassageNote({ kind: "picture", blockId: "ph" }),
  ).toThrow(/Select a picture/);
  expect(() =>
    session.addPassageNote({ kind: "picture", blockId: "missing" }),
  ).toThrow(/Select a picture/);
  const id = session.addPassageNote(pictureAnchor);
  const anchorOf = () =>
    session.state.book.notes.find((note) => note.id === id)?.anchor;
  expect(anchorOf()).toEqual(pictureAnchor);
  expect(session.passageAnchors).toEqual([{ id, anchor: pictureAnchor }]);

  // Moving the picture (editor-mapped) keeps the attachment.
  const [paragraph] = withBlocks().blocks;
  if (!paragraph) throw new Error("Fixture changed");
  session.editDocument({ version: 1, blocks: [picture, paragraph] }, [
    { id: id ?? "", anchor: pictureAnchor },
  ]);
  expect(anchorOf()).toEqual(pictureAnchor);
  expect(() =>
    session.editDocument(withBlocks(), [
      { id: id ?? "", anchor: pictureAnchor },
    ]),
  ).toThrow(/does not match the chapter/);

  // Removal without editor mapping detaches rather than guessing.
  session.editDocument(withBlocks());
  const detached = {
    kind: "detached",
    previous: pictureAnchor,
    reason: "content-removed",
  };
  expect(anchorOf()).toEqual(detached);
  expect(session.state.book.notes).toHaveLength(1);
  expect(() => session.reattachNote(id ?? "", pictureAnchor)).toThrow();

  session.editDocument(withBlocks({ ...picture, id: "other" }));
  expect(
    session.reattachNote(id ?? "", { kind: "picture", blockId: "other" }),
  ).toBe(true);
  expect(anchorOf()).toEqual({ kind: "picture", blockId: "other" });

  // Undoing a note removal after its picture went restores it detached.
  session.removeNote(id ?? "");
  session.editDocument(withBlocks());
  expect(session.undoNoteRemoval()).toBe(id);
  expect(anchorOf()).toMatchObject({ kind: "detached" });
});

test("stored picture attachments must name a picture in their chapter", () => {
  const { session, withBlocks } = fixture();
  session.editDocument(withBlocks(picture));
  session.addPassageNote(pictureAnchor);
  const saved = { revision: 2, book: structuredClone(session.state.book) };
  expect(openWritingBook(saved).kind).toBe("editable");
  const onProse = structuredClone(saved);
  const note = onProse.book.notes[0];
  if (note?.anchor.kind !== "picture") throw new Error("Fixture changed");
  note.anchor.blockId = withBlocks().blocks[0]?.id ?? "";
  expect(openWritingBook(onProse).kind).toBe("recovery");
  // Schema 6 predates picture attachments, so it cannot contain them.
  const legacy = structuredClone(saved) as unknown as {
    book: { schemaVersion: number };
  };
  legacy.book.schemaVersion = 6;
  expect(openWritingBook(legacy).kind).toBe("recovery");
  const undescribed = structuredClone(saved);
  const block = undescribed.book.chapter?.document.blocks[1];
  if (block?.kind !== "picture") throw new Error("Fixture changed");
  block.alt = "";
  expect(openWritingBook(undescribed).kind).toBe("recovery");
});

test("asset references include live chapters and trash", () => {
  const { session, withBlocks } = fixture();
  session.editDocument(withBlocks(picture));
  session.changeChapters({ kind: "create", title: "Second" });
  const book = session.state.book;
  const trashed: WritingBook = {
    ...book,
    trash: [
      {
        chapter: {
          id: "gone",
          title: "Removed",
          document: {
            version: 1,
            blocks: [{ ...picture, id: "p", assetId: "trash-asset" }],
          },
        },
        index: 2,
        groupId: null,
        removedAt: "2026-12-09T12:00:00.000Z",
      },
    ],
  };
  expect([...bookAssetIds(trashed)].sort()).toEqual(
    [picture.assetId, "trash-asset"].sort(),
  );
});
