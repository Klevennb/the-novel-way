import { openBook } from "./book-navigation";
import type { Page } from "@playwright/test";
import {
  createWritingBook,
  savedWritingBookSchema,
  type SavedWritingBook,
  type WritingBook,
  type WritingChapter,
} from "../../src/features/book";
import { countWords, type Block } from "../../src/features/manuscript";
import { sha256Hex, type PictureAsset } from "../../src/features/media";
import type { ReadingState } from "../../src/features/reader";
import { png } from "../unit/image-fixtures";

export const NOW = "2026-12-09T12:00:00.000Z";
let sequence = 0;

export const paragraph = (id: string, text: string): Block => ({
  id,
  kind: "paragraph",
  runs: text ? [{ text, marks: [] }] : [],
});
export const chapter = (
  id: string,
  title: string,
  blocks: Block[],
): WritingChapter => ({ id, title, document: { version: 1, blocks } });
/** A chapter of numbered paragraphs, long enough to scroll through. */
export const longChapter = (id: string, title: string, count = 60) =>
  chapter(
    id,
    title,
    Array.from({ length: count }, (_, index) =>
      paragraph(
        `${id}-p${index + 1}`,
        `Paragraph ${index + 1} of ${title}. ${"The tide came in slowly over the long grey stones. ".repeat(4)}`,
      ),
    ),
  );

const writing = (item: WritingChapter, before: number, index: number) => ({
  id: `activity-${++sequence}-${index}`,
  chapterId: item.id,
  chapterTitle: item.title,
  kind: "writing" as const,
  occurredAt: NOW,
  date: "2026-12-09",
  before,
  after: countWords(item.document),
  countVersion: 1 as const,
});

/** A valid saved book whose activity matches its chapters exactly. */
export function bookWith(
  chapters: WritingChapter[],
  change: (book: WritingBook) => void = () => {},
): SavedWritingBook {
  let id = 0;
  const book: WritingBook = createWritingBook("UTC", {
    id: () => `reader-book-${++id}`,
    now: () => NOW,
  });
  book.title = "The Tidewater";
  book.chapter = chapters[0] ?? null;
  book.remainingChapters = chapters.slice(1);
  book.activity = chapters.map((item, index) => writing(item, 0, index));
  change(book);
  return savedWritingBookSchema.parse({ revision: 1, book });
}

/** The same book with changed chapters, recorded as new writing. */
export function revisedBook(
  saved: SavedWritingBook,
  chapters: WritingChapter[],
): SavedWritingBook {
  const previous = new Map(
    [saved.book.chapter, ...saved.book.remainingChapters].flatMap((item) =>
      item ? [[item.id, countWords(item.document)] as const] : [],
    ),
  );
  const book = structuredClone(saved.book);
  book.chapter = chapters[0] ?? null;
  book.remainingChapters = chapters.slice(1);
  book.activity.push(
    ...chapters.map((item, index) =>
      writing(item, previous.get(item.id) ?? 0, index),
    ),
  );
  return savedWritingBookSchema.parse({
    revision: saved.revision + 1,
    book,
  });
}

/** A verified, decodable picture with a PNG display copy. */
export async function decodablePicture(
  width = 120,
  height = 80,
): Promise<PictureAsset> {
  const bytes = png(width, height);
  const sha256 = await sha256Hex(bytes);
  const id = `7a1e2d3c-4b5a-4968-8776-${String(++sequence).padStart(12, "0")}`;
  const image = {
    mediaType: "image/png" as const,
    size: bytes.length,
    width,
    height,
    sha256,
  };
  return {
    metadata: {
      id,
      name: "harbour.png",
      addedAt: NOW,
      ...image,
      display: image,
    },
    original: bytes,
    display: bytes,
  };
}

/** Restore a book (and its pictures) into this browser's empty storage. */
export async function seedBook(
  page: Page,
  saved: SavedWritingBook,
  assets: PictureAsset[] = [],
  reading?: ReadingState,
  base?: string,
) {
  await openBook(page, "writing", base);
  await page.getByRole("button", { name: "Create book" }).waitFor();
  await page.evaluate(
    async ({ saved, assets, reading }) => {
      const path = "/src/platform/browser/backup-repository.ts";
      const {
        BrowserBackupRepository,
      }: typeof import("../../src/platform/browser/backup-repository") =
        await import(path);
      const repository = new BrowserBackupRepository();
      const bytes = (values: number[]) => new Uint8Array(values);
      const id = await repository.stage(
        {
          active: saved,
          recovery: [],
          ...(assets.length
            ? {
                assets: assets.map((asset) => ({
                  metadata: asset.metadata,
                  original: bytes(asset.original),
                  display: bytes(asset.display),
                })),
              }
            : {}),
          ...(reading ? { reading } : {}),
        },
        { expected: null },
      );
      await repository.activate(id);
      repository.close();
    },
    {
      saved,
      reading,
      assets: assets.map((asset) => ({
        metadata: asset.metadata,
        original: [...asset.original],
        display: [...asset.display],
      })),
    },
  );
}

/** Run a function over the raw writing database, outside the app. */
export async function withDatabase<T>(
  page: Page,
  action: string,
  argument: unknown = null,
): Promise<T> {
  return page.evaluate(
    async ({ action, argument }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("the-novel-way-writing");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const request = <R>(value: IDBRequest<R>) =>
        new Promise<R>((resolve, reject) => {
          value.onsuccess = () => resolve(value.result);
          value.onerror = () => reject(value.error);
        });
      try {
        const run = new Function(
          "db",
          "request",
          "argument",
          `return (async () => { ${action} })();`,
        );
        return await run(db, request, argument);
      } finally {
        db.close();
      }
    },
    { action, argument },
  );
}

/** The active book's stored envelope. */
export const storedBook = (page: Page) =>
  withDatabase<SavedWritingBook>(
    page,
    `const head = await request(db.transaction("heads").objectStore("heads").get("active"));
     return (await request(db.transaction("books").objectStore("books").get(head.datasetId))).payload;`,
  );
/** Remembered reading state for a book, as stored. */
export const storedReading = (page: Page, bookId: string) =>
  withDatabase<ReadingState | undefined>(
    page,
    `const entries = await request(db.transaction("library").objectStore("library").getAll());
     const entry = entries.find(row => row.payload.storageKey === "active");
     return (await request(db.transaction("reading").objectStore("reading").get([entry.id, argument])))?.payload;`,
    bookId,
  );
/** Replace the active book's stored content, as another tab's save would. */
export const replaceStoredBook = (page: Page, saved: SavedWritingBook) =>
  withDatabase<void>(
    page,
    `const head = await request(db.transaction("heads").objectStore("heads").get("active"));
     const tx = db.transaction("books", "readwrite");
     await request(tx.objectStore("books").put({ id: head.datasetId, payload: argument }));`,
    saved,
  );

/** The same book with one chapter moved to the trash, as removal records it. */
export function withoutChapter(
  saved: SavedWritingBook,
  chapterId: string,
): SavedWritingBook {
  const book = structuredClone(saved.book);
  const live = [book.chapter, ...book.remainingChapters].flatMap((item) =>
    item ? [item] : [],
  );
  const index = live.findIndex((item) => item.id === chapterId);
  const removed = live[index];
  if (!removed) throw new Error("Fixture chapter missing");
  const remaining = live.filter((item) => item.id !== chapterId);
  book.chapter = remaining[0] ?? null;
  book.remainingChapters = remaining.slice(1);
  book.trash.push({ chapter: removed, index, groupId: null, removedAt: NOW });
  book.activity.push({
    ...writing(removed, countWords(removed.document), index),
    kind: "chapter-removed",
    after: 0,
  });
  return savedWritingBookSchema.parse({ revision: saved.revision + 1, book });
}
