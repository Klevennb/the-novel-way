import { openBook } from "./book-navigation";
import { createHash } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import type { Page } from "@playwright/test";
import type { SavedWritingBook } from "../../src/features/book";
import type { Block } from "../../src/features/manuscript";
import type { AssetMetadata } from "../../src/features/media";
import { NOW, bookWith, chapter } from "./reader-fixtures";

const VOCABULARY =
  "The lantern shone beside the harbour while a quiet traveller listened to the wind and remembered the journey home".split(
    " ",
  );
const WORDS_PER_PARAGRAPH = 150;
/** Photographs compress poorly; noise keeps backup sizes realistic. */
const PICTURE_SIZE = { width: 512, height: 384 };

export interface LargeFixture {
  saved: SavedWritingBook;
  pictures: { metadata: AssetMetadata; base64: string }[];
  pictureBytes: number;
}

/** A deterministic, uncompressible RGBA PNG. */
function noisyPng(seed: number, width: number, height: number): Buffer {
  const u32 = (value: number) => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32BE(value);
    return bytes;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const pixels = Buffer.alloc(height * (1 + width * 4));
  let state = seed;
  for (let index = 0; index < pixels.length; index++) {
    // Scanline filter bytes stay 0; everything else is pseudorandom.
    if (index % (1 + width * 4) === 0) continue;
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    pixels[index] = state >>> 24;
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function picture(index: number) {
  const bytes = noisyPng(index + 1, PICTURE_SIZE.width, PICTURE_SIZE.height);
  const image = {
    mediaType: "image/png" as const,
    size: bytes.length,
    ...PICTURE_SIZE,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  const id = `5c0ffee0-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
  const metadata: AssetMetadata = {
    id,
    name: `plate-${index + 1}.png`,
    addedAt: NOW,
    ...image,
    display: image,
  };
  return { metadata, base64: bytes.toString("base64"), size: bytes.length };
}

/**
 * A book of `words` manuscript words over `chapters` chapters, with one
 * captioned picture at the end of each of the first `pictures` chapters.
 */
export function largeBook(
  words: number,
  chapters: number,
  pictures: number,
): LargeFixture {
  const assets = Array.from({ length: pictures }, (_, index) => picture(index));
  let written = 0;
  const items = Array.from({ length: chapters }, (_, index) => {
    const blocks: Block[] = [];
    const target = Math.floor(words / chapters);
    for (let count = 0; count < target; count += WORDS_PER_PARAGRAPH) {
      const text = Array.from(
        { length: Math.min(WORDS_PER_PARAGRAPH, target - count) },
        () => VOCABULARY[written++ % VOCABULARY.length],
      ).join(" ");
      blocks.push({
        id: `c${index}-p${count}`,
        kind: "paragraph",
        runs: [{ text, marks: [] }],
      });
    }
    const asset = assets[index];
    if (asset)
      blocks.push({
        id: `c${index}-picture`,
        kind: "picture",
        assetId: asset.metadata.id,
        caption: "",
        alt: `Plate ${index + 1}`,
        decorative: false,
        width: "medium",
      });
    return chapter(`chapter-${index}`, `Chapter ${index + 1}`, blocks);
  });
  return {
    saved: bookWith(items, (book) => {
      book.title = `A ${words}-word book`;
    }),
    pictures: assets.map(({ metadata, base64 }) => ({ metadata, base64 })),
    pictureBytes: assets.reduce((sum, asset) => sum + asset.size, 0),
  };
}

/** Restore a large fixture into this browser's empty storage. */
export async function seedLargeBook(page: Page, fixture: LargeFixture) {
  await openBook(page);
  await page.getByRole("button", { name: "Create book" }).waitFor();
  await page.evaluate(
    async ({ saved, pictures }) => {
      const path = "/src/platform/browser/backup-repository.ts";
      const {
        BrowserBackupRepository,
      }: typeof import("../../src/platform/browser/backup-repository") =
        await import(path);
      const decode = (base64: string) =>
        Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const repository = new BrowserBackupRepository();
      const assets = pictures.map(({ metadata, base64 }) => {
        const bytes = decode(base64);
        return { metadata, original: bytes, display: bytes };
      });
      const id = await repository.stage(
        { active: saved, recovery: [], ...(assets.length ? { assets } : {}) },
        { expected: null },
      );
      await repository.activate(id);
      repository.close();
    },
    { saved: fixture.saved, pictures: fixture.pictures },
  );
}
