import {
  allChapters,
  orderedChapters,
  type SavedWritingBook,
  type WritingChapter,
} from "../book";
import type { Block, PictureBlock } from "../manuscript";
import type { AssetMetadata } from "../media";
import { hasCover, snapshotDocumentVersion } from "./backup-model";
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
  HISTORY_FORMAT_VERSION,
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
  return {
    ...blockWithoutAsset(block),
    omitted: omittedSource(block.assetId, assets),
  };
}

function omittedSource(id: string, assets: ReadonlyMap<string, AssetMetadata>) {
  const metadata = assets.get(id);
  if (!metadata)
    throw new Error(
      "A picture file's details are missing from this browser's storage, so a transfer cannot be made. Nothing was changed.",
    );
  const { name, mediaType, size, width, height, sha256 } = metadata;
  return { name, mediaType, size, width, height, sha256 };
}

function blockWithoutAsset(block: PictureBlock) {
  return {
    id: block.id,
    kind: "picture" as const,
    caption: block.caption,
    alt: block.alt,
    decorative: block.decorative,
    width: block.width,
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
  const omit = (saved: SavedWritingBook) => {
    const result = mapPictures(saved, (block) => omitPicture(block, assets));
    const cover = saved.book.cover;
    if (cover && "assetId" in cover)
      result.book.cover = { omitted: omittedSource(cover.assetId, assets) };
    return result;
  };
  return bookTransferSchema.parse({
    format: TRANSFER_FORMAT,
    formatVersion: hasCover(snapshot)
      ? TRANSFER_FORMAT_VERSION
      : HISTORY_FORMAT_VERSION,
    schemaVersion: snapshot.active.book.schemaVersion,
    documentVersion: snapshotDocumentVersion(snapshot),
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
  omittedCover?: string;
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
    ...(book.cover && "omitted" in book.cover
      ? { omittedCover: book.cover.omitted.name || "Unnamed image" }
      : {}),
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
  return (
    `“${summary.title}” · ${plural(summary.chapters, "chapter")} · ${plural(summary.omittedPictures, "picture")} not included · ${plural(summary.retainedCopies, "retained recovery copy", "retained recovery copies")}. Pictures not included: their places, captions, descriptions and notes are kept so you can reattach each file.` +
    (summary.omittedCover
      ? " Cover image omitted: " + summary.omittedCover + "."
      : "")
  );
}

/** What the author still has to reattach after an import. */
export function describeOmissions(summary: TransferSummary): string[] {
  const lines = summary.reattach.map(
    (item) =>
      `${item.title}: ${plural(item.count, "picture")} to reattach from the Pictures panel`,
  );
  if (summary.omittedCover)
    lines.unshift(
      "Cover image omitted: " +
        summary.omittedCover +
        ". Choose a file in Book details.",
    );
  if (summary.trashedOmitted)
    lines.push(
      `Trash: ${plural(summary.trashedOmitted, "picture")} without files`,
    );
  return lines;
}

/** Serialization that ignores which file, if any, a picture points to. */
function withoutPictureSources(
  saved: SavedWritingBook,
  assets?: ReadonlyMap<string, AssetMetadata>,
) {
  const cover = saved.book.cover;
  return JSON.stringify(
    saved,
    function (this: Record<string, unknown>, key, value: unknown) {
      if (
        key === "cover" &&
        value === cover &&
        cover &&
        "assetId" in cover &&
        assets?.has(cover.assetId)
      )
        return { omitted: omittedSource(cover.assetId, assets) };
      return this.kind === "picture" && (key === "assetId" || key === "omitted")
        ? undefined
        : value;
    },
  );
}

/**
 * A retained copy that came back through a transfer differs from the local
 * one only by its omitted picture files. Keep the local copy, which still has
 * its pictures, rather than refusing the import as an identity collision.
 * Any other difference is kept so activation refuses it explicitly.
 */
export function transferHistory(
  incoming: readonly RecoveryRecord[],
  local: readonly RecoveryRecord[],
  assets?: ReadonlyMap<string, AssetMetadata>,
): RecoveryRecord[] {
  return incoming.filter((record) => {
    const existing = local.find((item) => item.id === record.id);
    return (
      !existing ||
      existing.createdAt !== record.createdAt ||
      withoutPictureSources(existing.saved, assets) !==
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
  const history = await repository.history();
  // Compare a local cover with the exact metadata that a transfer would carry.
  // Only load the snapshot when a matching record uses a local cover.
  const incomingIds = new Set(
    parsed.recovery
      .filter((record) => record.saved.book.cover)
      .map((record) => record.id),
  );
  const compareFiles = history.some(
    ({ id, saved }) =>
      incomingIds.has(id) && saved.book.cover && "assetId" in saved.book.cover,
  );
  const assets = compareFiles
    ? (await repository.snapshot())?.assets
    : undefined;
  const recovery = transferHistory(
    parsed.recovery,
    history,
    new Map(assets?.map((asset) => [asset.metadata.id, asset.metadata])),
  );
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
