import { z } from "zod";
import {
  backupSnapshotSchema,
  recoveryRecordSchema,
  requireCompleteAssets,
  hasCover,
  type BackupSnapshot,
} from "./backup-model";
import { savedWritingBookSchema } from "../book";
import {
  assetMetadataSchema,
  sha256Hex,
  verifyPictureAsset,
  type PictureAsset,
} from "../media";
import { readArchive, writeArchive } from "./backup-archive";
import { readingStateSchema } from "../reader";
import { printLayoutSchema } from "../print/content";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
/**
 * Format 2 adds picture files; format 1 packages contain none. Format 3 adds
 * `reading.json`, the reader's settings and place. Format 4 adds
 * `print.json`, the print layout, and may also hold `reading.json`. Each
 * package uses the oldest format that can hold it, so older apps can still
 * restore packages without the newer settings. Format 5 adds restore point
 * reasons to recovery records and may hold either settings file.
 * Format 6 carries cover settings in the active book or retained copies.
 */
const PICTURE_FORMAT_VERSION = 2;
const READING_FORMAT_VERSION = 3;
const PRINT_FORMAT_VERSION = 4;
const RETENTION_FORMAT_VERSION = 5;
const COVER_FORMAT_VERSION = 6;
const manifestFields = {
  format: z.literal("the-novel-way-backup"),
  schemaVersion: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
    z.literal(7),
    z.literal(8),
    z.literal(9),
    z.literal(10),
    z.literal(11),
    z.literal(12),
    z.literal(13),
    z.literal(14),
    z.literal(15),
  ]),
  bookId: z.string().min(1),
  files: z.array(
    z.strictObject({
      path: z.string(),
      size: z.number().int().nonnegative(),
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
    }),
  ),
};
const manifestSchema = z.union([
  z.strictObject({ ...manifestFields, formatVersion: z.literal(1) }),
  z.strictObject({
    ...manifestFields,
    formatVersion: z.union([
      z.literal(PICTURE_FORMAT_VERSION),
      z.literal(READING_FORMAT_VERSION),
      z.literal(PRINT_FORMAT_VERSION),
      z.literal(RETENTION_FORMAT_VERSION),
      z.literal(COVER_FORMAT_VERSION),
    ]),
    assets: z.array(assetMetadataSchema),
  }),
]);
const jsonBytes = (value: unknown) => encoder.encode(JSON.stringify(value));
/** Required in format 3, optional from format 4 and absent before. */
const READING_PATH = "reading.json";
/** Required in format 4, optional from format 5 and absent before. */
const PRINT_PATH = "print.json";

function readSettings(
  formatVersion: number,
  reading: Uint8Array | undefined,
  print: Uint8Array | undefined,
) {
  const readingAllowed = formatVersion >= READING_FORMAT_VERSION;
  const readingRequired = formatVersion === READING_FORMAT_VERSION;
  if ((reading && !readingAllowed) || (!reading && readingRequired))
    throw new Error("Backup reading settings do not match its format.");
  const printAllowed = formatVersion >= PRINT_FORMAT_VERSION;
  const printRequired = formatVersion === PRINT_FORMAT_VERSION;
  if ((print && !printAllowed) || (!print && printRequired))
    throw new Error("Backup print layout does not match its format.");
  const parse = (bytes: Uint8Array): unknown =>
    JSON.parse(decoder.decode(bytes));
  return {
    ...(reading ? { reading: readingStateSchema.parse(parse(reading)) } : {}),
    ...(print ? { print: printLayoutSchema.parse(parse(print)) } : {}),
  };
}
const hasReasons = (snapshot: Pick<BackupSnapshot, "recovery">) =>
  snapshot.recovery.some((record) => record.reason !== undefined);
function formatFor(snapshot: BackupSnapshot): number {
  if (hasCover(snapshot)) return COVER_FORMAT_VERSION;
  if (hasReasons(snapshot)) return RETENTION_FORMAT_VERSION;
  if (snapshot.print) return PRINT_FORMAT_VERSION;
  return snapshot.reading ? READING_FORMAT_VERSION : PICTURE_FORMAT_VERSION;
}
const assetPath = (id: string, part: "original" | "display") =>
  `assets/${id}/${part}`;

export async function encodeBackup(
  raw: BackupSnapshot,
): Promise<Uint8Array<ArrayBuffer>> {
  // Parsing clones the book synchronously, before the first asynchronous
  // hash; picture bytes are immutable once stored.
  const snapshot = backupSnapshotSchema.parse(raw);
  requireCompleteAssets(snapshot);
  const assets: PictureAsset[] = [];
  // Never export a picture whose bytes no longer match their record.
  for (const asset of snapshot.assets ?? [])
    assets.push(await verifyPictureAsset(asset));
  const entries: Record<string, Uint8Array> = {
    "book.json": jsonBytes(snapshot.active),
  };
  for (const record of snapshot.recovery)
    entries[`recovery/${record.id}.json`] = jsonBytes(record);
  if (snapshot.reading) entries[READING_PATH] = jsonBytes(snapshot.reading);
  if (snapshot.print) entries[PRINT_PATH] = jsonBytes(snapshot.print);
  for (const asset of assets) {
    entries[assetPath(asset.metadata.id, "original")] = asset.original;
    entries[assetPath(asset.metadata.id, "display")] = asset.display;
  }
  const files = await Promise.all(
    Object.entries(entries).map(async ([path, bytes]) => ({
      path,
      size: bytes.length,
      sha256: await sha256Hex(bytes),
    })),
  );
  entries["manifest.json"] = jsonBytes({
    format: "the-novel-way-backup",
    formatVersion: formatFor(snapshot),
    schemaVersion: snapshot.active.book.schemaVersion,
    bookId: snapshot.active.book.id,
    files,
    assets: assets.map((asset) => asset.metadata),
  });
  return writeArchive(entries);
}

async function readAssets(
  entries: Record<string, Uint8Array>,
  metadata: unknown[],
): Promise<PictureAsset[]> {
  const assets: PictureAsset[] = [];
  for (const raw of metadata) {
    const { id } = assetMetadataSchema.parse(raw);
    assets.push(
      await verifyPictureAsset({
        metadata: raw,
        original: entries[assetPath(id, "original")],
        display: entries[assetPath(id, "display")],
      }),
    );
  }
  return assets;
}

export async function decodeBackup(input: Uint8Array): Promise<BackupSnapshot> {
  const entries = readArchive(new Uint8Array(input));
  const parse = (path: string): unknown => {
    const bytes = entries[path];
    if (!bytes) throw new Error(`Required backup entry is missing: ${path}`);
    return JSON.parse(decoder.decode(bytes));
  };
  const manifest = manifestSchema.parse(parse("manifest.json"));
  const listed = new Set(manifest.files.map((file) => file.path));
  if (
    listed.size !== manifest.files.length ||
    listed.has("manifest.json") ||
    listed.size !== Object.keys(entries).length - 1
  )
    throw new Error("Backup manifest does not match the archive.");
  for (const file of manifest.files) {
    const bytes = entries[file.path];
    if (
      !bytes ||
      bytes.length !== file.size ||
      (await sha256Hex(bytes)) !== file.sha256
    )
      throw new Error(
        "Backup hash or size check failed. Keep the file and try another backup.",
      );
  }
  const rawActive = parse("book.json");
  const declared = z
    .object({ book: z.object({ schemaVersion: z.number() }) })
    .parse(rawActive);
  if (declared.book.schemaVersion !== manifest.schemaVersion)
    throw new Error("Backup schema version does not match its book.");
  const active = savedWritingBookSchema.parse(rawActive);
  if (active.book.id !== manifest.bookId)
    throw new Error("Backup book identity does not match.");
  const recovery = Object.keys(entries)
    .filter((path) => path.startsWith("recovery/"))
    .map((path) => {
      const record = recoveryRecordSchema.parse(parse(path));
      if (path !== `recovery/${record.id}.json`)
        throw new Error("Recovery identity does not match its path.");
      return record;
    });
  if (
    (manifest.formatVersion === COVER_FORMAT_VERSION) !==
    hasCover({ active, recovery })
  )
    throw new Error("Backup cover settings do not match the format.");
  if (
    manifest.formatVersion !== COVER_FORMAT_VERSION &&
    (manifest.formatVersion === RETENTION_FORMAT_VERSION) !==
      hasReasons({ recovery })
  )
    throw new Error("Backup restore point reasons do not match its format.");
  const assets =
    "assets" in manifest ? await readAssets(entries, manifest.assets) : [];
  if (
    Object.keys(entries).filter((path) => path.startsWith("assets/")).length !==
    assets.length * 2
  )
    throw new Error(
      "Backup contains picture files its manifest does not list.",
    );
  const snapshot = backupSnapshotSchema.parse({
    active,
    recovery,
    ...(assets.length ? { assets } : {}),
    ...readSettings(
      manifest.formatVersion,
      entries[READING_PATH],
      entries[PRINT_PATH],
    ),
  });
  requireCompleteAssets(snapshot);
  return snapshot;
}
