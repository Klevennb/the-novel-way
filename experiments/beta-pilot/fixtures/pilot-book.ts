import { createHash } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import {
  createWritingBook,
  savedWritingBookSchema,
  type WritingBook,
  type WritingChapter,
} from "../../../src/features/book";
import { countWords, type Block } from "../../../src/features/manuscript";
import type { PictureAsset } from "../../../src/features/media";
import type { BackupSnapshot } from "../../../src/features/recovery";

export const PILOT_NOW = "2026-12-26T12:00:00.000Z";

/** The ticket's representative manuscript. */
export const PILOT_BOOK = {
  words: 150_000,
  chapters: 50,
  pictures: 24,
  /**
   * Display derivatives are at most 1,600 pixels on the long edge, JPEG at
   * quality 0.85 for photographs. 400Ã—300 pseudorandom RGBA PNGs are about
   * 470 KB each and cannot compress, a conservative stand-in for that size.
   */
  picture: { width: 400, height: 300 },
} as const;

/** The size of a generated book; tests use smaller shapes for speed. */
export interface BookShape {
  words: number;
  chapters: number;
  pictures: number;
}

const VOCABULARY =
  "The lantern shone beside the harbour while a quiet traveller listened to the wind and remembered the journey home".split(
    " ",
  );
const WORDS_PER_PARAGRAPH = 150;

export interface PilotPicture {
  assetId: string;
  mediaType: "image/png";
  bytes: Uint8Array<ArrayBuffer>;
  sha256: string;
}

/** A deterministic, uncompressible RGBA PNG. */
function noisyPng(
  seed: number,
  width: number,
  height: number,
): Uint8Array<ArrayBuffer> {
  const u32 = (value: number) => {
    const out = Buffer.alloc(4);
    out.writeUInt32BE(value);
    return out;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const row = 1 + width * 4;
  const pixels = Buffer.alloc(height * row);
  let state = seed;
  for (let index = 0; index < pixels.length; index++) {
    if (index % row === 0) continue;
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    pixels[index] = state >>> 24;
  }
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(pixels)),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}

export function pilotPicture(index: number): PilotPicture {
  const { width, height } = PILOT_BOOK.picture;
  const bytes = noisyPng(index + 1, width, height);
  return {
    assetId: `5c0ffee0-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    mediaType: "image/png",
    bytes,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

const chapter = (
  id: string,
  title: string,
  blocks: Block[],
): WritingChapter => ({
  id,
  title,
  status: "Drafting",
  wordTarget: 3000,
  document: { version: 1, blocks },
});

function prose(index: number, words: number, revision: number): Block[] {
  const blocks: Block[] = [];
  let written = index * 7 + revision;
  for (let count = 0; count < words; count += WORDS_PER_PARAGRAPH) {
    const text = Array.from(
      { length: Math.min(WORDS_PER_PARAGRAPH, words - count) },
      () => VOCABULARY[written++ % VOCABULARY.length],
    ).join(" ");
    blocks.push({
      id: `c${index}-p${count}`,
      kind: "paragraph",
      runs: [{ text, marks: [] }],
    });
  }
  return blocks;
}

function pilotChapter(
  shape: BookShape,
  index: number,
  revision = 0,
): WritingChapter {
  const blocks = prose(
    index,
    Math.floor(shape.words / shape.chapters),
    revision,
  );
  if (index < shape.pictures)
    blocks.push({
      id: `c${index}-picture`,
      kind: "picture",
      assetId: pilotPicture(index).assetId,
      caption: `Plate ${index + 1}`,
      alt: `An illustration for chapter ${index + 1}`,
      decorative: false,
      width: "medium",
    });
  return chapter(`chapter-${index}`, `Chapter ${index + 1}`, blocks);
}

function bookOf(chapters: WritingChapter[]): WritingBook {
  let sequence = 0;
  const book = createWritingBook("UTC", {
    id: () => `pilot-book-${++sequence}`,
    now: () => PILOT_NOW,
  });
  const [first] = chapters;
  if (!first) throw new Error("A pilot book needs at least one chapter.");
  book.title = "The Tidewater Pilot";
  book.chapter = first;
  book.remainingChapters = chapters.slice(1);
  // Progress is derived from activity, which must match the manuscript.
  book.activity = chapters.map((item, index) => ({
    id: `pilot-activity-${index}`,
    chapterId: item.id,
    chapterTitle: item.title,
    kind: "writing" as const,
    occurredAt: PILOT_NOW,
    date: PILOT_NOW.slice(0, 10),
    before: 0,
    after: countWords(item.document),
    countVersion: 1 as const,
  }));
  return savedWritingBookSchema.parse({ revision: 1, book }).book;
}

/** Version 1: the whole illustrated manuscript. */
export const pilotBook = (shape: BookShape = PILOT_BOOK) =>
  bookOf(
    Array.from({ length: shape.chapters }, (_, i) => pilotChapter(shape, i)),
  );

/**
 * Version 2: every tenth chapter from the fourth is revised, and a new
 * chapter follows the tenth (or ends a shorter book).
 */
export function revisedPilotBook(shape: BookShape = PILOT_BOOK): WritingBook {
  const chapters = Array.from({ length: shape.chapters }, (_, index) =>
    pilotChapter(shape, index, index % 10 === 3 ? 1 : 0),
  );
  chapters.splice(
    10,
    0,
    chapter("chapter-new", "Interlude", prose(99, 2000, 0)),
  );
  return bookOf(chapters);
}

export const pilotPictures = (shape: BookShape = PILOT_BOOK) =>
  Array.from({ length: shape.pictures }, (_, index) => pilotPicture(index));

/** A stored picture record for the fixture, display and original alike. */
export function pilotAsset(picture: PilotPicture): PictureAsset {
  const { width, height } = PILOT_BOOK.picture;
  const image = {
    mediaType: picture.mediaType,
    size: picture.bytes.length,
    width,
    height,
    sha256: picture.sha256,
  };
  return {
    metadata: {
      id: picture.assetId,
      name: `${picture.assetId}.png`,
      addedAt: PILOT_NOW,
      ...image,
      display: image,
    },
    original: picture.bytes,
    display: picture.bytes,
  };
}

/** A full-backup snapshot of the fixture book with all its pictures. */
export function pilotSnapshot(
  book: WritingBook,
  shape: BookShape = PILOT_BOOK,
): BackupSnapshot {
  return {
    active: { revision: 1, book },
    recovery: [],
    assets: pilotPictures(shape).map(pilotAsset),
  };
}
