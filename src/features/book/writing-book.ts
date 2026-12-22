import {
  countWords,
  WORD_COUNT_VERSION,
  documentSchema,
  proseOf,
  type ManuscriptDocument,
  type MarkerStyle,
  type OmittedPictureSource,
} from "../manuscript/content";
import {
  defaultWritingPreferences,
  type WritingPreferences,
} from "./writing-preferences";
import { applyPassageAnchors, type BookNote } from "../notes";
import type { WritingGoal } from "./onboarding";
import {
  emptyIdeaBoard,
  emptyMindMaps,
  type IdeaBoard,
  type MindMaps,
} from "../brainstorming/content";
import type { Citation } from "../citations/content";

export interface WritingPorts {
  id(): string;
  now(): string;
}
export interface WritingActivity {
  id: string;
  chapterId: string;
  occurredAt: string;
  date: string;
  before: number;
  after: number;
  countVersion: 1;
  kind?:
    "writing" | "chapter-removed" | "chapter-restored" | "chapter-recovered";
  chapterTitle?: string;
}
export type BookCover = { assetId: string } | { omitted: OmittedPictureSource };
/**
 * Each book uses the oldest schema that can hold it, so books without newer
 * settings stay readable by earlier versions: schema 13 requires a cover,
 * schema 14 requires at least one citation, with an optional cover, and
 * schema 15 requires symbol markers, with an optional cover and citations.
 */
export type WritingBook = BookFields &
  (
    | {
        schemaVersion: 12;
        cover?: never;
        citations?: never;
        markerStyle?: never;
      }
    | {
        schemaVersion: 13;
        cover: BookCover;
        citations?: never;
        markerStyle?: never;
      }
    | {
        schemaVersion: 14;
        cover?: BookCover;
        citations: Citation[];
        markerStyle?: never;
      }
    | {
        schemaVersion: 15;
        cover?: BookCover;
        citations?: Citation[];
        markerStyle: "symbols";
      }
  );
export interface BookFields {
  countVersion: 1;
  writingPreferences: WritingPreferences;
  id: string;
  title: string;
  author: string;
  remainingChapters: WritingChapter[];
  groups: { id: string; title: string; chapterIds: string[] }[];
  goal: WritingGoal | null;
  goalBaseline?: { date: string; words: number };
  createdAt: string;
  reportingTimeZone: string;
  chapter: WritingChapter | null;
  trash: TrashedChapter[];
  activity: WritingActivity[];
  notes: BookNote[];
  /** Author-only brainstorming; never part of manuscript counts or projections. */
  ideaBoard: IdeaBoard;
  /** Author-only named mind maps; never part of counts or projections. */
  mindMaps: MindMaps;
}

interface BookSettings {
  cover: BookCover | undefined;
  citations: readonly Citation[];
  markerStyle: MarkerStyle;
}
const settingsOf = (book: WritingBook): BookSettings => ({
  cover: book.cover,
  citations: bookCitations(book),
  markerStyle: bookMarkerStyle(book),
});

/** Rebuild a book from its settings with the oldest schema that holds them. */
function settleSchema(
  book: WritingBook,
  { cover, citations, markerStyle }: BookSettings,
): WritingBook {
  // Keep every existing key in place: serialized comparisons, such as
  // matching retained copies on import, depend on a stable key order.
  const fields: BookFields = { ...book };
  for (const key of ["cover", "citations", "markerStyle"])
    Reflect.deleteProperty(fields, key);
  if (markerStyle === "symbols")
    return {
      ...fields,
      schemaVersion: 15,
      ...(cover ? { cover } : {}),
      ...(citations.length ? { citations: [...citations] } : {}),
      markerStyle,
    };
  if (citations.length)
    return {
      ...fields,
      schemaVersion: 14,
      ...(cover ? { cover } : {}),
      citations: [...citations],
    };
  if (cover) return { ...fields, schemaVersion: 13, cover };
  return { ...fields, schemaVersion: 12 };
}

export function withCover(
  book: WritingBook,
  assetId: string | null,
): WritingBook {
  return settleSchema(book, {
    ...settingsOf(book),
    cover: assetId === null ? undefined : { assetId },
  });
}

/** Replace the citation collection; an empty one needs no newer schema. */
export function withCitations(
  book: WritingBook,
  citations: readonly Citation[],
): WritingBook {
  return settleSchema(book, { ...settingsOf(book), citations });
}

/** The book's citations; books before schema 14 have none. */
export function bookCitations(book: WritingBook): readonly Citation[] {
  return book.citations ?? [];
}

/** Label markers with numbers or symbols; only symbols need schema 15. */
export function withMarkerStyle(
  book: WritingBook,
  markerStyle: MarkerStyle,
): WritingBook {
  return settleSchema(book, { ...settingsOf(book), markerStyle });
}

/** Books before schema 15 label markers with numbers. */
export function bookMarkerStyle(book: WritingBook): MarkerStyle {
  return book.markerStyle ?? "numbers";
}

export interface WritingChapter {
  id: string;
  title: string;
  document: ManuscriptDocument;
  status?: "Not started" | "Drafting" | "Revising" | "Complete";
  wordTarget?: number | null;
}
export interface TrashedChapter {
  chapter: WritingChapter;
  index: number;
  groupId: string | null;
  removedAt: string;
}
export function orderedChapters(book: WritingBook): WritingChapter[] {
  return book.chapter ? [book.chapter, ...book.remainingChapters] : [];
}
export interface SavedWritingBook {
  revision: number;
  book: WritingBook;
}
export interface WritingRepository {
  load(): Promise<unknown>;
  create(book: WritingBook): Promise<SavedWritingBook>;
  save(
    expectedRevision: number,
    book: WritingBook,
    editedChapterId?: string,
  ): Promise<SavedWritingBook>;
}

/**
 * One formatter per time zone. Constructing formatters dominated validating
 * long activity histories; formatting itself is cheap and deterministic.
 * An invalid zone throws on construction and is never cached.
 */
const reportingFormats = new Map<string, Intl.DateTimeFormat>();
function reportingFormat(timeZone: string): Intl.DateTimeFormat {
  const cached = reportingFormats.get(timeZone);
  if (cached) return cached;
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  reportingFormats.set(timeZone, format);
  return format;
}

export function reportingDate(instant: string, timeZone: string): string {
  const parts = reportingFormat(timeZone).formatToParts(new Date(instant));
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function createWritingBook(
  timeZone: string,
  ports: WritingPorts,
): WritingBook & { chapter: WritingChapter } {
  const createdAt = ports.now();
  reportingDate(createdAt, timeZone);
  return {
    schemaVersion: 12,
    writingPreferences: { ...defaultWritingPreferences },
    countVersion: WORD_COUNT_VERSION,
    id: ports.id(),
    title: "My book",
    author: "",
    remainingChapters: [],
    groups: [],
    goal: null,
    createdAt,
    reportingTimeZone: timeZone,
    chapter: {
      id: ports.id(),
      title: "Chapter 1",
      document: {
        version: 1,
        blocks: [{ id: ports.id(), kind: "paragraph", runs: [] }],
      },
    },
    activity: [],
    notes: [],
    trash: [],
    ideaBoard: emptyIdeaBoard(),
    mindMaps: emptyMindMaps(),
  };
}

export function editWritingBook(
  book: WritingBook,
  text: string,
  ports: WritingPorts,
  chapterId = book.chapter?.id,
): WritingBook {
  const chapter = orderedChapters(book).find((item) => item.id === chapterId);
  if (!chapter) throw new Error("This chapter is no longer available.");
  if (
    chapter.document.blocks.some(
      (block) =>
        block.kind !== "paragraph" ||
        block.runs.some((run) => !("marks" in run) || run.marks.length),
    )
  )
    throw new Error(
      "Use the canonical editor to preserve formatted manuscript content.",
    );
  const document: ManuscriptDocument = {
    version: 1,
    blocks: text.split("\n").map((line, index) => ({
      id: chapter.document.blocks[index]?.id ?? ports.id(),
      kind: "paragraph",
      runs: line ? [{ text: line, marks: [] }] : [],
    })),
  };
  return editWritingDocument(book, document, ports, chapterId);
}

/**
 * Replace a chapter document, applying editor-mapped note anchors and dated
 * activity in the same snapshot so they commit or fail together.
 */
export function editWritingDocument(
  book: WritingBook,
  raw: unknown,
  ports: WritingPorts,
  chapterId = book.chapter?.id,
  anchors?: readonly { id: string; anchor: unknown }[],
): WritingBook {
  const chapter = orderedChapters(book).find((item) => item.id === chapterId);
  if (!chapter) throw new Error("This chapter is no longer available.");
  const document = documentSchema.parse(raw);
  if (!picturesDescribed(document))
    throw new Error(
      "Each picture needs alt text or must be marked decorative.",
    );
  const occurredAt = ports.now();
  return {
    ...book,
    chapter:
      chapterId === book.chapter?.id ? { ...chapter, document } : book.chapter,
    remainingChapters: book.remainingChapters.map((item) =>
      item.id === chapterId ? { ...item, document } : item,
    ),
    notes: applyPassageAnchors(book.notes, chapter.id, document, anchors),
    activity: [
      ...book.activity,
      {
        id: ports.id(),
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        kind: "writing",
        occurredAt,
        date: reportingDate(occurredAt, book.reportingTimeZone),
        before: countWords(chapter.document),
        after: countWords(document),
        countVersion: WORD_COUNT_VERSION,
      },
    ],
  };
}

export function chapterText(
  book: WritingBook,
  chapterId = book.chapter?.id,
): string {
  const chapter = orderedChapters(book).find((item) => item.id === chapterId);
  if (!chapter) return "";
  return chapter.document.blocks.map(proseOf).join("\n");
}

/**
 * Reader and export inputs are an explicit whitelist of manuscript fields.
 * Picture placeholders are editor-only and never reach reading content.
 */
export function manuscriptProjection(book: WritingBook) {
  return {
    title: book.title,
    chapters: orderedChapters(book).map(({ id, title, document }) => ({
      id,
      title,
      document: {
        ...structuredClone(document),
        blocks: structuredClone(document.blocks).filter(
          (block) => block.kind !== "picture-placeholder",
        ),
      },
    })),
  };
}

/** A picture must have alt text unless the author marked it decorative. */
export function picturesDescribed(document: ManuscriptDocument): boolean {
  return document.blocks.every(
    (block) =>
      block.kind !== "picture" || block.decorative || !!block.alt.trim(),
  );
}

/** Live chapters followed by trashed ones: every chapter the book keeps. */
export function allChapters(book: WritingBook): WritingChapter[] {
  return [...orderedChapters(book), ...book.trash.map((item) => item.chapter)];
}

/**
 * Every stored picture the book refers to, in live chapters and trash.
 * Pictures omitted by a book transfer refer to no stored file.
 */
export function bookAssetIds(book: WritingBook): Set<string> {
  const ids = new Set<string>();
  if (book.cover && "assetId" in book.cover) ids.add(book.cover.assetId);
  for (const chapter of allChapters(book))
    for (const block of chapter.document.blocks)
      if (block.kind === "picture" && "assetId" in block)
        ids.add(block.assetId);
  return ids;
}
