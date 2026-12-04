import {
  countWords,
  WORD_COUNT_VERSION,
  type ManuscriptDocument,
} from "../manuscript/content";
import type { ChapterNote } from "../notes";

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
}
export interface WritingBook {
  schemaVersion: 2;
  countVersion: 1;
  id: string;
  title: string;
  createdAt: string;
  reportingTimeZone: string;
  chapter: { id: string; title: string; document: ManuscriptDocument };
  activity: WritingActivity[];
  notes: ChapterNote[];
}
export interface SavedWritingBook {
  revision: number;
  book: WritingBook;
}
export interface WritingRepository {
  load(): Promise<unknown>;
  create(book: WritingBook): Promise<SavedWritingBook>;
  save(expectedRevision: number, book: WritingBook): Promise<SavedWritingBook>;
}

export function reportingDate(instant: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(instant));
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function createWritingBook(
  timeZone: string,
  ports: WritingPorts,
): WritingBook {
  const createdAt = ports.now();
  reportingDate(createdAt, timeZone);
  return {
    schemaVersion: 2,
    countVersion: WORD_COUNT_VERSION,
    id: ports.id(),
    title: "My book",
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
  };
}

export function editWritingBook(
  book: WritingBook,
  text: string,
  ports: WritingPorts,
): WritingBook {
  const document: ManuscriptDocument = {
    version: 1,
    blocks: text.split("\n").map((line, index) => ({
      id: book.chapter.document.blocks[index]?.id ?? ports.id(),
      kind: "paragraph",
      runs: line ? [{ text: line, marks: [] }] : [],
    })),
  };
  const occurredAt = ports.now();
  return {
    ...book,
    chapter: { ...book.chapter, document },
    activity: [
      ...book.activity,
      {
        id: ports.id(),
        chapterId: book.chapter.id,
        occurredAt,
        date: reportingDate(occurredAt, book.reportingTimeZone),
        before: countWords(book.chapter.document),
        after: countWords(document),
        countVersion: WORD_COUNT_VERSION,
      },
    ],
  };
}

export function chapterText(book: WritingBook): string {
  return book.chapter.document.blocks
    .map((block) =>
      "runs" in block ? block.runs.map((run) => run.text).join("") : "",
    )
    .join("\n");
}

/** Reader and export inputs are an explicit whitelist of manuscript fields. */
export function manuscriptProjection(book: WritingBook) {
  return {
    title: book.title,
    chapters: [
      {
        id: book.chapter.id,
        title: book.chapter.title,
        document: structuredClone(book.chapter.document),
      },
    ],
  };
}
