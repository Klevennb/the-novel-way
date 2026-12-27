import { unzipSync, zipSync, type Zippable } from "fflate";
import { z } from "zod";
import {
  decodeBackup,
  encodeBackup,
  MAX_BACKUP_BYTES,
  MAX_BACKUP_ENTRIES,
  MAX_EXPANDED_BYTES,
  type BackupSnapshot,
} from "../../../src/features/recovery";
import { sha256Hex } from "../../../src/features/media";
import { versionManifestSchema } from "../worker/schema";

/**
 * A prototype of keeping complete beta reading rounds in a full backup. It is
 * not the app's format: it shows what such a format needs. Book entries stay
 * byte-for-byte what `encodeBackup` writes, and are checked by `decodeBackup`.
 */
const ROOT = "beta-reading/";
const MANIFEST = `${ROOT}manifest.json`;
const ROUND_PATH =
  /^beta-reading\/([0-9a-f-]{36})\/(round\.json|chapters\/[0-9a-f]{64}\.json|pictures\/[0-9a-f]{64})$/;
const BOOK_PATH =
  /^(manifest\.json|book\.json|reading\.json|print\.json|recovery\/[0-9a-f-]+\.json|assets\/[0-9a-f-]+\/(original|display))$/;

const sha = z.string().regex(/^[0-9a-f]{64}$/);
const roundRecordSchema = z.strictObject({
  roundId: z.string().uuid(),
  name: z.string().min(1).max(120),
  state: z.enum(["active", "closed"]),
  synchronizedAt: z.string(),
  versions: z.array(
    z.strictObject({
      number: z.number().int().positive(),
      publishedAt: z.string(),
      manifest: versionManifestSchema,
    }),
  ),
  feedback: z.array(
    z.strictObject({
      seq: z.number().int().positive(),
      version: z.number().int().positive(),
      reader: z.string(),
      receivedAt: z.string(),
      submission: z.unknown(),
    }),
  ),
  pictureTypes: z.record(sha, z.string()),
  /** Pictures whose bytes the book already holds, by hash, to its entry. */
  pictureRefs: z.record(sha, z.string().regex(/^assets\/[0-9a-f-]+\/display$/)),
});
type RoundRecord = z.infer<typeof roundRecordSchema>;

export interface RoundArchive extends Omit<RoundRecord, "pictureRefs"> {
  chapters: Map<string, Uint8Array>;
  pictures: Map<string, Uint8Array>;
}

export interface ArchiveLimits {
  maxBytes: number;
  maxExpandedBytes: number;
  maxEntries: number;
}
export const APP_LIMITS: ArchiveLimits = {
  maxBytes: MAX_BACKUP_BYTES,
  maxExpandedBytes: MAX_EXPANDED_BYTES,
  maxEntries: MAX_BACKUP_ENTRIES,
};

/** The backup would exceed a bound; nothing was written. */
export class ArchiveTooLargeError extends Error {
  constructor(
    readonly measure: keyof ArchiveLimits,
    readonly actual: number,
    readonly limit: number,
  ) {
    super(
      `The backup with its rounds needs ${actual} against a limit of ${limit} (${measure}).`,
    );
  }
}

const json = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value));

function roundEntries(round: RoundArchive, bookDisplays: Map<string, string>) {
  const prefix = `${ROOT}${round.roundId}/`;
  const entries: Record<string, Uint8Array> = {};
  const pictureRefs: Record<string, string> = {};
  for (const [hash, bytes] of round.chapters)
    entries[`${prefix}chapters/${hash}.json`] = bytes;
  for (const [hash, bytes] of round.pictures) {
    const shared = bookDisplays.get(hash);
    if (shared) pictureRefs[hash] = shared;
    else entries[`${prefix}pictures/${hash}`] = bytes;
  }
  const record: RoundRecord = {
    roundId: round.roundId,
    name: round.name,
    state: round.state,
    synchronizedAt: round.synchronizedAt,
    versions: round.versions,
    feedback: round.feedback,
    pictureTypes: round.pictureTypes,
    pictureRefs,
  };
  entries[`${prefix}round.json`] = json(record);
  return entries;
}

function check(
  measure: keyof ArchiveLimits,
  actual: number,
  limits: ArchiveLimits,
) {
  if (actual > limits[measure])
    throw new ArchiveTooLargeError(measure, actual, limits[measure]);
}

/** Write a full backup that also holds complete rounds, within the app's bounds. */
export async function encodeRoundBackup(
  snapshot: BackupSnapshot,
  rounds: RoundArchive[],
  limits: ArchiveLimits = APP_LIMITS,
): Promise<Uint8Array> {
  const entries = unzipSync(await encodeBackup(snapshot));
  const bookDisplays = new Map(
    (snapshot.assets ?? []).map((asset) => [
      asset.metadata.display.sha256,
      `assets/${asset.metadata.id}/display`,
    ]),
  );
  const added = Object.assign(
    {},
    ...rounds.map((round) => roundEntries(round, bookDisplays)),
  ) as Record<string, Uint8Array>;
  const files = await Promise.all(
    Object.entries(added).map(async ([path, bytes]) => ({
      path,
      size: bytes.length,
      sha256: await sha256Hex(bytes),
    })),
  );
  added[MANIFEST] = json({
    format: "the-novel-way-beta-rounds",
    formatVersion: 1,
    bookId: snapshot.active.book.id,
    files,
  });
  const all = { ...entries, ...added };
  check("maxEntries", Object.keys(all).length, limits);
  check(
    "maxExpandedBytes",
    Object.values(all).reduce((sum, bytes) => sum + bytes.length, 0),
    limits,
  );
  const zippable: Zippable = Object.fromEntries(
    Object.entries(all).map(([path, bytes]) => [
      path,
      /\/(display|original)$|\/pictures\//.test(path)
        ? [bytes, { level: 0 }]
        : bytes,
    ]),
  );
  const archive = zipSync(zippable, { level: 6 });
  check("maxBytes", archive.length, limits);
  return archive;
}

export interface DecodedRoundBackup {
  snapshot: BackupSnapshot;
  rounds: RoundArchive[];
  /** Rounds that failed verification. The writing still restores. */
  damaged: { roundId: string; problem: string }[];
}

const manifestSchema = z.strictObject({
  format: z.literal("the-novel-way-beta-rounds"),
  formatVersion: z.literal(1),
  bookId: z.string(),
  files: z.array(
    z.strictObject({
      path: z.string(),
      size: z.number().int().nonnegative(),
      sha256: sha,
    }),
  ),
});

/** Inflate within the bounds, admitting only known paths. */
function boundedEntries(bytes: Uint8Array, limits: ArchiveLimits) {
  check("maxBytes", bytes.length, limits);
  let count = 0;
  let expanded = 0;
  return unzipSync(bytes, {
    filter(file) {
      if (
        !BOOK_PATH.test(file.name) &&
        file.name !== MANIFEST &&
        !ROUND_PATH.test(file.name)
      )
        throw new Error("Unsafe archive path.");
      check("maxEntries", ++count, limits);
      check("maxExpandedBytes", (expanded += file.originalSize), limits);
      return true;
    },
  });
}

async function verifyRound(
  roundId: string,
  entries: Record<string, Uint8Array>,
): Promise<RoundArchive> {
  const prefix = `${ROOT}${roundId}/`;
  const raw = entries[`${prefix}round.json`];
  if (!raw) throw new Error("The round record is missing.");
  const record = roundRecordSchema.parse(
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)),
  );
  if (record.roundId !== roundId)
    throw new Error("The round identity does not match its path.");
  const chapters = new Map<string, Uint8Array>();
  const pictures = new Map<string, Uint8Array>();
  for (const version of record.versions) {
    for (const chapter of version.manifest.chapters) {
      const bytes = entries[`${prefix}chapters/${chapter.sha256}.json`];
      if (!bytes || (await sha256Hex(bytes)) !== chapter.sha256)
        throw new Error(`Version ${version.number} is missing a chapter.`);
      chapters.set(chapter.sha256, bytes);
    }
    for (const hash of version.manifest.pictures) {
      const reference = record.pictureRefs[hash];
      const bytes = reference
        ? entries[reference]
        : entries[`${prefix}pictures/${hash}`];
      if (!bytes || (await sha256Hex(bytes)) !== hash)
        throw new Error(`Version ${version.number} is missing a picture.`);
      pictures.set(hash, bytes);
    }
  }
  return {
    roundId: record.roundId,
    name: record.name,
    state: record.state,
    synchronizedAt: record.synchronizedAt,
    versions: record.versions,
    feedback: record.feedback,
    pictureTypes: record.pictureTypes,
    chapters,
    pictures,
  };
}

/**
 * Restore the book exactly as the app would, then verify each round
 * separately. A damaged round never prevents the writing from restoring.
 */
export async function decodeRoundBackup(
  bytes: Uint8Array,
  limits: ArchiveLimits = APP_LIMITS,
): Promise<DecodedRoundBackup> {
  const entries = boundedEntries(bytes, limits);
  const book = Object.fromEntries(
    Object.entries(entries).filter(([path]) => !path.startsWith(ROOT)),
  );
  const snapshot = await decodeBackup(zipSync(book));
  const rawManifest = entries[MANIFEST];
  if (!rawManifest) return { snapshot, rounds: [], damaged: [] };
  const manifest = manifestSchema.parse(
    JSON.parse(new TextDecoder().decode(rawManifest)),
  );
  if (manifest.bookId !== snapshot.active.book.id)
    throw new Error("The rounds belong to another book.");
  const failed = new Map<string, string>();
  const roundOf = (path: string) => ROUND_PATH.exec(path)?.[1] ?? "";
  for (const file of manifest.files) {
    const entry = entries[file.path];
    if (
      !entry ||
      entry.length !== file.size ||
      (await sha256Hex(entry)) !== file.sha256
    )
      failed.set(roundOf(file.path), "A round file is missing or damaged.");
  }
  const ids = [...new Set(manifest.files.map((file) => roundOf(file.path)))];
  const rounds: RoundArchive[] = [];
  for (const id of ids) {
    if (failed.has(id)) continue;
    try {
      rounds.push(await verifyRound(id, entries));
    } catch (error) {
      failed.set(
        id,
        error instanceof Error ? error.message : "The round could not be read.",
      );
    }
  }
  return {
    snapshot,
    rounds,
    damaged: [...failed].map(([roundId, problem]) => ({ roundId, problem })),
  };
}
