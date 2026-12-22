import { z } from "zod";
import { savedWritingBookSchema } from "../book";
import { readingStateSchema } from "../reader";
import { printLayoutSchema } from "../print/content";
import {
  MAX_RECOVERY_RECORDS,
  mebibytes,
  recoveryRecordSchema,
  snapshotAssetIds,
  snapshotDocumentVersion,
  hasCover,
} from "./backup-model";

export const TRANSFER_FORMAT = "the-novel-way-transfer";
/**
 * Format 2 adds optional reader settings and place; format 3 adds an
 * optional print layout; format 4 adds restore point reasons to retained
 * copies. Format 5 adds omitted covers. Formats 1–4 still import.
 */
export const TRANSFER_FORMAT_VERSION = 5;
export const HISTORY_FORMAT_VERSION = 4;
const SUPPORTED_FORMAT_VERSIONS = [
  1,
  2,
  3,
  HISTORY_FORMAT_VERSION,
  TRANSFER_FORMAT_VERSION,
];
/**
 * Schema 10 combines goal baselines and the idea board; schema 11 adds named
 * mind maps; schema 12 adds chapter recovery and permanent trash removal.
 * Schema 13 adds covers, 14 adds citations and 15 adds symbol markers. The
 * header names the active book's schema, so schemas 8–14 still import.
 */
export const TRANSFER_SCHEMA_VERSION = 15;
/**
 * Document version 2 adds footnote markers and 3 adds citation references.
 * The header names the newest version any chapter uses, so transfers
 * without markers still declare 1.
 */
export const TRANSFER_DOCUMENT_VERSION = 3;
const SUPPORTED_SCHEMA_VERSIONS = [
  8,
  9,
  10,
  11,
  12,
  13,
  14,
  TRANSFER_SCHEMA_VERSION,
];
/**
 * Transfers are text only but repeat the book in every retained recovery
 * copy. This bound keeps parsing memory predictable in both browsers.
 */
export const MAX_TRANSFER_BYTES = 128 * 1024 * 1024;
/** Valid transfers nest about 14 levels; anything far deeper is hostile. */
export const MAX_TRANSFER_DEPTH = 32;

/** A transfer file was refused; the message is safe to show the author. */
export class TransferRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TransferRejectedError";
  }
}
const reject = (message: string): never => {
  throw new TransferRejectedError(message);
};

export const bookTransferSchema = z
  .strictObject({
    format: z.literal(TRANSFER_FORMAT),
    formatVersion: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(TRANSFER_FORMAT_VERSION),
      z.literal(HISTORY_FORMAT_VERSION),
    ]),
    schemaVersion: z.union([
      z.literal(8),
      z.literal(9),
      z.literal(10),
      z.literal(11),
      z.literal(TRANSFER_SCHEMA_VERSION),
      z.literal(12),
      z.literal(13),
      z.literal(14),
    ]),
    documentVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    countVersion: z.literal(1),
    exportedAt: z.iso.datetime(),
    mediaPolicy: z.literal("omitted"),
    active: savedWritingBookSchema,
    recovery: z.array(recoveryRecordSchema).max(MAX_RECOVERY_RECORDS),
    reading: readingStateSchema.optional(),
    print: printLayoutSchema.optional(),
  })
  .superRefine((transfer, context) => {
    const issue = (message: string) =>
      context.addIssue({ code: "custom", message });
    if (transfer.formatVersion === 1 && transfer.reading)
      issue("Format 1 transfers carry no reading settings.");
    if (transfer.formatVersion < 3 && transfer.print)
      issue("Format 1 and 2 transfers carry no print layout.");
    if (
      transfer.formatVersion < HISTORY_FORMAT_VERSION &&
      transfer.recovery.some((record) => record.reason !== undefined)
    )
      issue("Format 1–3 transfers carry no restore point reasons.");
    if (
      new Set(transfer.recovery.map((item) => item.id)).size !==
      transfer.recovery.length
    )
      issue("Duplicate recovery identity.");
    // Every picture must be explicitly omitted: a transfer never refers to
    // a stored file, in the active book, its trash or any retained copy.
    if (
      (transfer.formatVersion === TRANSFER_FORMAT_VERSION) !==
      hasCover(transfer)
    )
      issue("Transfer cover settings do not match the format.");
    if (transfer.documentVersion !== snapshotDocumentVersion(transfer))
      issue("Transfer document version does not match its chapters.");
    if (snapshotAssetIds(transfer).size)
      issue("A transferred picture refers to a stored file.");
  });
export type BookTransfer = z.infer<typeof bookTransferSchema>;

const headerSchema = z.object({
  format: z.unknown(),
  formatVersion: z.number(),
  schemaVersion: z.number(),
  documentVersion: z.number(),
  active: z.object({ book: z.object({ schemaVersion: z.number() }) }),
});

/** Deepest array/object nesting, found without building any values. */
export function nestingDepth(text: string): number {
  let depth = 0;
  let deepest = 0;
  let inString = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (inString) {
      if (character === "\\") index++;
      else if (character === '"') inString = false;
    } else if (character === '"') inString = true;
    else if (character === "{" || character === "[")
      deepest = Math.max(deepest, ++depth);
    else if (character === "}" || character === "]") depth--;
  }
  return deepest;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

export function encodeTransfer(raw: BookTransfer): Uint8Array<ArrayBuffer> {
  const transfer = bookTransferSchema.parse(raw);
  const bytes = encoder.encode(`${JSON.stringify(transfer, null, 2)}\n`);
  if (bytes.length > MAX_TRANSFER_BYTES)
    reject(
      `This book's transfer would exceed the ${mebibytes(MAX_TRANSFER_BYTES)} limit. Download a full backup instead.`,
    );
  return bytes;
}

function parseText(input: Uint8Array): unknown {
  if (input.length > MAX_TRANSFER_BYTES)
    reject(
      `The file is larger than the ${mebibytes(MAX_TRANSFER_BYTES)} transfer limit.`,
    );
  let text = "";
  try {
    text = decoder.decode(input);
  } catch {
    reject("The file is not a UTF-8 JSON book transfer.");
  }
  if (nestingDepth(text) > MAX_TRANSFER_DEPTH)
    reject("The file is nested too deeply to be a book transfer.");
  try {
    return JSON.parse(text);
  } catch {
    return reject(
      "The transfer file is incomplete or damaged; it may have been cut off while copying.",
    );
  }
}

/**
 * Admit a transfer file only when the whole of it validates. Nothing it
 * describes is fetched or resolved: picture sources stay descriptive.
 */
export function decodeTransfer(input: Uint8Array): BookTransfer {
  const raw = parseText(input);
  const header = headerSchema.safeParse(raw);
  if (!header.success || header.data.format !== TRANSFER_FORMAT)
    return reject(
      "This file is not a book transfer from The Novel Way. Restore a .novelway full backup with Choose full backup.",
    );
  const { formatVersion, schemaVersion, documentVersion, active } = header.data;
  // Compare the raw header with the raw book: normalization would hide a
  // schema 8 book declared as schema 9.
  const schemas = [schemaVersion, active.book.schemaVersion];
  if (
    formatVersion > TRANSFER_FORMAT_VERSION ||
    documentVersion > TRANSFER_DOCUMENT_VERSION ||
    schemas.some((version) => version > TRANSFER_SCHEMA_VERSION)
  )
    reject(
      "This transfer was made by a newer version of The Novel Way. Update the app on this computer, then import it again.",
    );
  if (
    !SUPPORTED_FORMAT_VERSIONS.includes(formatVersion) ||
    !SUPPORTED_SCHEMA_VERSIONS.includes(schemaVersion) ||
    schemaVersion !== active.book.schemaVersion
  )
    reject("This transfer's version is not supported.");
  const parsed = bookTransferSchema.safeParse(raw);
  if (!parsed.success)
    return reject(
      "The transfer file is inconsistent: its chapters, notes, pictures or history do not validate.",
    );
  return parsed.data;
}
