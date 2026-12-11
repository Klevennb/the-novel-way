import {
  allChapters,
  orderedChapters,
  type SavedWritingBook,
  type WritingChapter,
} from "../book";
import type { Block, PictureBlock } from "../manuscript";
import type { AssetMetadata } from "../media";
import type {
  BackupRepository,
  BackupSnapshot,
  RecoveryRecord,
} from "./backup-model";
import type { VerifiedReplacement } from "./book-replacement";
import {
  bookTransferSchema,
  TRANSFER_FORMAT,
  TRANSFER_FORMAT_VERSION,
  TRANSFER_SCHEMA_VERSION,
  type BookTransfer,
} from "./transfer-codec";

function mapPictures(
  saved: SavedWritingBook,
  change: (picture: PictureBlock) => Block,
): SavedWritingBook {
  const chapter = (item: WritingChapter): WritingChapter => ({
    ...item,
    document: {
      ...item.document,
      blocks: item.document.blocks.map((block) =>
        block.kind === "picture" ? change(block) : block,
      ),
    },
  });
  const { book } = saved;
  return {
    revision: saved.revision,
    book: {
      ...book,
      chapter: book.chapter && chapter(book.chapter),
      remainingChapters: book.remainingChapters.map(chapter),
      trash: book.trash.map((item) => ({
        ...item,
        chapter: chapter(item.chapter),
      })),
    },
  };
}

/**
 * Keep everything that describes the picture occurrence and its original
 * file, but no reference to stored bytes. Identity, and so notes, survive.
 */
function omitPicture(
  block: PictureBlock,
  assets: ReadonlyMap<string, AssetMetadata>,
): PictureBlock {
  if (!("assetId" in block)) return block;
  const metadata = assets.get(block.assetId);
  if (!metadata)
    throw new Error(
      "A picture file's details are missing from this browser's storage, so a transfer cannot be made. Nothing was changed.",
    );
  const { name, mediaType, size, width, height, sha256 } = metadata;
  return {
    id: block.id,
    kind: "picture",
    caption: block.caption,
    alt: block.alt,
    decorative: block.decorative,
    width: block.width,
    omitted: { name, mediaType, size, width, height, sha256 },
  };
}

/**
 * Build a transfer from an immutable snapshot. The snapshot (and the stored
 * book and pictures it was read from) is never modified.
 */
export function createTransfer(
  snapshot: BackupSnapshot,
  exportedAt: string,
): BookTransfer {
  const assets = new Map(
    (snapshot.assets ?? []).map((asset) => [asset.metadata.id, asset.metadata]),
  );
  const omit = (saved: SavedWritingBook) =>
    mapPictures(saved, (block) => omitPicture(block, assets));
  return bookTransferSchema.parse({
    format: TRANSFER_FORMAT,
    formatVersion: TRANSFER_FORMAT_VERSION,
    schemaVersion: TRANSFER_SCHEMA_VERSION,
    documentVersion: 1,
    countVersion: 1,
    exportedAt,
    mediaPolicy: "omitted",
    active: omit(snapshot.active),
    recovery: snapshot.recovery.map((record) => ({
      ...record,
      saved: omit(record.saved),
    })),
    ...(snapshot.reading ? { reading: snapshot.reading } : {}),
    ...(snapshot.print ? { print: snapshot.print } : {}),
  });
}

export interface TransferSummary {
  title: string;
  chapters: number;
  /** Pictures without files in the active book, including its trash. */
  omittedPictures: number;
  retainedCopies: number;
  /** Live chapters that have pictures to reattach, in book order. */
  reattach: { title: string; count: number }[];
  trashedOmitted: number;
}

const omittedIn = (chapter: WritingChapter) =>
  chapter.document.blocks.filter(
    (block) => block.kind === "picture" && "omitted" in block,
  ).length;

export function summarizeTransfer(transfer: BookTransfer): TransferSummary {
  const { book } = transfer.active;
  const live = orderedChapters(book);
  const omittedPictures = allChapters(book).reduce(
    (total, chapter) => total + omittedIn(chapter),
    0,
  );
  const reattach = live
    .map((chapter) => ({ title: chapter.title, count: omittedIn(chapter) }))
    .filter((item) => item.count > 0);
  return {
    title: book.title,
    chapters: live.length,
    omittedPictures,
    retainedCopies: transfer.recovery.length,
    reattach,
    trashedOmitted:
      omittedPictures - reattach.reduce((total, item) => total + item.count, 0),
  };
}

const plural = (count: number, noun: string, many = `${noun}s`) =>
  `${count} ${count === 1 ? noun : many}`;

/** One-line preview shown before any import. */
export function describeTransfer(summary: TransferSummary): string {
  return `“${summary.title}” · ${plural(summary.chapters, "chapter")} · ${plural(summary.omittedPictures, "picture")} not included · ${plural(summary.retainedCopies, "retained recovery copy", "retained recovery copies")}. Pictures not included: their places, captions, descriptions and notes are kept so you can reattach each file.`;
}

/** What the author still has to reattach after an import. */
export function describeOmissions(summary: TransferSummary): string[] {
  const lines = summary.reattach.map(
    (item) =>
      `${item.title}: ${plural(item.count, "picture")} to reattach from the Pictures panel`,
  );
  if (summary.trashedOmitted)
    lines.push(
      `Trash: ${plural(summary.trashedOmitted, "picture")} without files`,
    );
  return lines;
}

/** Serialization that ignores which file, if any, a picture points to. */
const withoutPictureSources = (saved: SavedWritingBook) =>
  JSON.stringify(saved, function (this: Record<string, unknown>, key, value) {
    return this.kind === "picture" && (key === "assetId" || key === "omitted")
      ? undefined
      : value;
  });

/**
 * A retained copy that came back through a transfer differs from the local
 * one only by its omitted picture files. Keep the local copy, which still has
 * its pictures, rather than refusing the import as an identity collision.
 * Any other difference is kept so activation refuses it explicitly.
 */
export function transferHistory(
  incoming: readonly RecoveryRecord[],
  local: readonly RecoveryRecord[],
): RecoveryRecord[] {
  return incoming.filter((record) => {
    const existing = local.find((item) => item.id === record.id);
    return (
      !existing ||
      existing.createdAt !== record.createdAt ||
      withoutPictureSources(existing.saved) !==
        withoutPictureSources(record.saved)
    );
  });
}

/**
 * Stage and activate a transferred book. With no verification the
 * installation must still be empty; otherwise staging pins a safety copy
 * and requires the verified revision, exactly as starting another book.
 * Imported activity is kept as history and never counted as new writing.
 */
export async function importTransfer(
  repository: BackupRepository,
  transfer: BookTransfer,
  verified: VerifiedReplacement | null,
): Promise<void> {
  const parsed = bookTransferSchema.parse(transfer);
  const recovery = transferHistory(parsed.recovery, await repository.history());
  const id = await repository.stage(
    {
      active: parsed.active,
      recovery,
      ...(parsed.reading ? { reading: parsed.reading } : {}),
      ...(parsed.print ? { print: parsed.print } : {}),
    },
    verified
      ? { expected: verified.saved, reason: "pre-replacement" }
      : { expected: null },
  );
  await repository.activate(id);
}
