import { z } from "zod";
import {
  backupSnapshotSchema,
  recoveryRecordSchema,
  type BackupSnapshot,
} from "./backup-model";
import { savedWritingBookSchema } from "../book";
import { readArchive, writeArchive } from "./backup-archive";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const manifestSchema = z.strictObject({
  format: z.literal("the-novel-way-backup"),
  formatVersion: z.literal(1),
  schemaVersion: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  bookId: z.string().min(1),
  files: z.array(
    z.strictObject({
      path: z.string(),
      size: z.number().int().nonnegative(),
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
    }),
  ),
});
async function hash(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
const jsonBytes = (value: unknown) => encoder.encode(JSON.stringify(value));

export async function encodeBackup(
  raw: BackupSnapshot,
): Promise<Uint8Array<ArrayBuffer>> {
  // Parsing clones synchronously, before the first asynchronous hash.
  const snapshot = backupSnapshotSchema.parse(raw);
  const entries: Record<string, Uint8Array> = {
    "book.json": jsonBytes(snapshot.active),
  };
  for (const record of snapshot.recovery)
    entries[`recovery/${record.id}.json`] = jsonBytes(record);
  const files = await Promise.all(
    Object.entries(entries).map(async ([path, bytes]) => ({
      path,
      size: bytes.length,
      sha256: await hash(bytes),
    })),
  );
  entries["manifest.json"] = jsonBytes({
    format: "the-novel-way-backup",
    formatVersion: 1,
    schemaVersion: snapshot.active.book.schemaVersion,
    bookId: snapshot.active.book.id,
    files,
  });
  return writeArchive(entries);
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
      (await hash(bytes)) !== file.sha256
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
  return backupSnapshotSchema.parse({ active, recovery });
}
