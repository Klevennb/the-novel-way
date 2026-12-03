import type { ManuscriptDocument, Note } from "../../src/features/manuscript";

export const manuscriptFixture: ManuscriptDocument = {
  version: 1,
  blocks: [
    {
      id: "opening",
      kind: "paragraph",
      runs: [{ text: "Hello world", marks: [] }],
    },
    {
      id: "heading",
      kind: "heading",
      level: 2,
      runs: [{ text: "Café Ελληνικά Привет", marks: ["bold", "italic"] }],
    },
    {
      id: "quote",
      kind: "quotation",
      runs: [{ text: "A remembered voice.", marks: ["italic"] }],
    },
    { id: "empty", kind: "paragraph", runs: [] },
    { id: "scene", kind: "scene-break" },
    {
      id: "picture",
      kind: "picture",
      assetId: "harbour",
      caption: "A harbour",
      alt: "Boats in the harbour",
      decorative: false,
      width: "medium",
    },
    {
      id: "placeholder",
      kind: "picture-placeholder",
      description: "Map to add later",
    },
  ],
};
export const noteFixture: Note[] = [
  {
    id: "note",
    body: "PRIVATE: keep this thought",
    anchor: {
      kind: "range",
      from: { blockId: "opening", offset: 6 },
      to: { blockId: "opening", offset: 11 },
      excerpt: "world",
    },
  },
  {
    id: "picture-note",
    body: "PRIVATE: picture research",
    anchor: { kind: "picture", blockId: "picture" },
  },
  {
    id: "old-note",
    body: "PRIVATE: preserved detached note",
    anchor: {
      kind: "detached",
      previous: { kind: "picture", blockId: "removed" },
      reason: "content-removed",
    },
  },
];
