import {
  createWritingBook,
  savedWritingBookSchema,
  type SavedWritingBook,
  type WritingChapter,
} from "../../src/features/book";
import { countWords } from "../../src/features/manuscript";
import type { BackupSnapshot } from "../../src/features/recovery";
import type { PictureAsset } from "../../src/features/media";
import { pictureAsset } from "./image-fixtures";
import type { MindMaps } from "../../src/features/brainstorming/content";

export const NOW = "2026-12-09T12:00:00.000Z";
export const RETAINED_ID = "5d0c8a8e-3f43-4d1e-9a51-1b6b7f4f2a10";

function ports(prefix: string) {
  let id = 0;
  return { id: () => `${prefix}-${++id}`, now: () => NOW };
}

const writing = (chapter: WritingChapter, id: string) => ({
  id,
  chapterId: chapter.id,
  chapterTitle: chapter.title,
  kind: "writing" as const,
  occurredAt: NOW,
  date: "2026-12-09",
  before: 0,
  after: countWords(chapter.document),
  countVersion: 1 as const,
});

/**
 * A book exercising every authoring field a transfer carries: formatting,
 * Unicode, statuses, targets, groups, a goal, preferences, chapter, passage
 * and picture notes, trash with a picture, and dated activity.
 */
export function richBook(
  liveAssetId: string,
  trashedAssetId: string,
  prefix = "book",
): SavedWritingBook {
  const book = createWritingBook("UTC", ports(prefix));
  const first: WritingChapter = {
    id: `${prefix}-ch1`,
    title: "Arrival",
    status: "Revising",
    wordTarget: 2500,
    document: {
      version: 1,
      blocks: [
        {
          id: "h1",
          kind: "heading",
          level: 2,
          runs: [{ text: "Harbour", marks: ["bold"] }],
        },
        {
          id: "p1",
          kind: "paragraph",
          runs: [
            { text: "Rain fell on ", marks: [] },
            { text: "Ålesund’s", marks: ["italic"] },
            { text: " roofs — 雨.", marks: [] },
          ],
        },
        {
          id: "pic-live",
          kind: "picture",
          assetId: liveAssetId,
          caption: "The old light",
          alt: "A lighthouse on a cliff",
          decorative: false,
          width: "full",
        },
        { id: "q1", kind: "quotation", runs: [{ text: "Hold", marks: [] }] },
        { id: "sb", kind: "scene-break" },
        { id: "ph", kind: "picture-placeholder", description: "Map" },
      ],
    },
  };
  const second: WritingChapter = {
    id: `${prefix}-ch2`,
    title: "Second",
    status: "Drafting",
    wordTarget: null,
    document: {
      version: 1,
      blocks: [
        { id: "p2", kind: "paragraph", runs: [{ text: "More", marks: [] }] },
      ],
    },
  };
  const cut: WritingChapter = {
    id: `${prefix}-cut`,
    title: "Cut scene",
    document: {
      version: 1,
      blocks: [
        { id: "p3", kind: "paragraph", runs: [{ text: "Gone", marks: [] }] },
        {
          id: "pic-cut",
          kind: "picture",
          assetId: trashedAssetId,
          caption: "",
          alt: "",
          decorative: true,
          width: "small",
        },
      ],
    },
  };
  book.title = "The Lighthouse";
  book.author = "A. Writer";
  book.chapter = first;
  book.remainingChapters = [second];
  book.groups = [{ id: "act-1", title: "Act I", chapterIds: [first.id] }];
  book.goal = { target: 50000, start: "2026-11-01", end: "2026-11-30" };
  book.writingPreferences = { ...book.writingPreferences, font: "mono" };
  book.trash = [{ chapter: cut, index: 2, groupId: null, removedAt: NOW }];
  book.activity = [
    writing(first, "a1"),
    writing(second, "a2"),
    writing(cut, "a3"),
    {
      ...writing(cut, "a4"),
      kind: "chapter-removed",
      before: countWords(cut.document),
      after: 0,
    },
  ];
  book.notes = [
    {
      id: "note-chapter",
      chapterId: first.id,
      title: "Private",
      body: "Only the author reads this",
      anchor: { kind: "chapter" },
    },
    {
      id: "note-range",
      chapterId: first.id,
      title: "",
      body: "Check the town",
      anchor: {
        kind: "range",
        from: { blockId: "p1", offset: 13 },
        to: { blockId: "p1", offset: 22 },
        excerpt: "Ålesund’s",
        context: { before: "Rain fell on ", after: " roofs — 雨." },
      },
    },
    {
      id: "note-picture",
      chapterId: first.id,
      title: "",
      body: "Find a sharper print",
      anchor: { kind: "picture", blockId: "pic-live" },
    },
    {
      id: "note-cut-picture",
      chapterId: cut.id,
      title: "",
      body: "Trashed picture note",
      anchor: { kind: "picture", blockId: "pic-cut" },
    },
  ];
  book.ideaBoard = ideaBoard(first.id, cut.id);
  book.mindMaps = mindMaps(first.id, cut.id);
  return savedWritingBookSchema.parse({ revision: 9, book });
}

/**
 * Live and trashed cards, a labeled connection, an explicitly removed
 * connection and one suspended by its removed card, with links to a live and
 * a trashed chapter.
 */
export function ideaBoard(liveChapterId: string, trashedChapterId: string) {
  const position = (x: number, y: number) => ({ x, y });
  const hero = {
    id: "card-hero",
    kind: "character" as const,
    title: "Keeper",
    body: "Afraid of the dark — 灯台守.\nLine two",
    position: position(40, 40),
    chapterIds: [liveChapterId, trashedChapterId],
  };
  const light = {
    id: "card-light",
    kind: "place" as const,
    title: "Lighthouse",
    body: "",
    position: position(300, 120),
    chapterIds: [],
  };
  const storm = {
    id: "card-storm",
    kind: "scene" as const,
    title: "Storm",
    body: "Cut for now",
    position: position(600, 400),
    chapterIds: [liveChapterId],
  };
  return {
    cards: [hero, light],
    connections: [
      {
        id: "link-lives",
        sourceId: hero.id,
        targetId: light.id,
        label: "lives in",
      },
    ],
    cardTrash: [{ card: storm, index: 1, removedAt: NOW }],
    connectionTrash: [
      {
        connection: {
          id: "link-old",
          sourceId: light.id,
          targetId: hero.id,
          label: "",
        },
        index: 1,
        removedAt: NOW,
        reason: "explicit" as const,
      },
      {
        connection: {
          id: "link-storm",
          sourceId: storm.id,
          targetId: hero.id,
          label: "tests",
        },
        index: 1,
        removedAt: NOW,
        reason: "endpoint-removed" as const,
      },
    ],
  };
}

/**
 * A live map with ordered branches, a collapsed node, a saved viewport, a
 * removed branch with a descendant, and a removed map; links to a live and a
 * trashed chapter.
 */
export function mindMaps(
  liveChapterId: string,
  trashedChapterId: string,
): MindMaps {
  const node = (
    id: string,
    parentId: string | null,
    title: string,
    extra: { body?: string; collapsed?: boolean; chapterIds?: string[] } = {},
  ) => ({
    id,
    parentId,
    title,
    body: extra.body ?? "",
    collapsed: extra.collapsed ?? false,
    chapterIds: extra.chapterIds ?? [],
  });
  return {
    maps: [
      {
        id: "map-plot",
        name: "Plot — 筋書き",
        nodes: [
          node("node-plot", null, "The storm year"),
          node("node-act1", "node-plot", "Arrival", {
            body: "Line one\nLine two",
            chapterIds: [liveChapterId, trashedChapterId],
          }),
          node("node-act2", "node-plot", "Departure", { collapsed: true }),
          node("node-ferry", "node-act2", "The ferry"),
        ],
        viewport: { x: -120, y: 40, zoom: 150 },
        nodeTrash: [
          {
            nodes: [
              node("node-cut", "node-plot", "Cut subplot"),
              node("node-cut-child", "node-cut", "Its scene", {
                chapterIds: [liveChapterId],
              }),
            ],
            index: 1,
            removedAt: NOW,
          },
        ],
      },
    ],
    mapTrash: [
      {
        map: {
          id: "map-old",
          name: "Old themes",
          nodes: [node("node-old", null, "Loss")],
          viewport: { x: 0, y: 0, zoom: 100 },
          nodeTrash: [],
        },
        index: 0,
        removedAt: NOW,
      },
    ],
  };
}

/** A stored book with a retained copy, and all the picture files they use. */
export async function richSnapshot(): Promise<{
  snapshot: BackupSnapshot;
  assets: PictureAsset[];
}> {
  const live = await pictureAsset({ name: "lighthouse.png" });
  const cut = await pictureAsset({ name: "cut.png" });
  const older = await pictureAsset({ name: "older.png" });
  const retained = richBook(older.metadata.id, cut.metadata.id, "book");
  retained.revision = 3;
  return {
    assets: [live, cut, older],
    snapshot: {
      active: richBook(live.metadata.id, cut.metadata.id),
      recovery: [{ id: RETAINED_ID, createdAt: NOW, saved: retained }],
      assets: [live, cut, older],
    },
  };
}
