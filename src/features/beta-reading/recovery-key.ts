import { z } from "zod";
import { PORTABLE_ID_MAX_LENGTH, secretSchema } from "./sharing-contract";

export const RECOVERY_KEY_FORMAT = "the-novel-way-book-recovery-key";
export const RECOVERY_KEY_VERSION = 1;
export const RECOVERY_KEY_EXTENSION = ".novelway-key";
/** Far larger than any key file, small enough to refuse other files quickly. */
export const RECOVERY_KEY_MAX_BYTES = 8192;

const keyFileSchema = z.strictObject({
  format: z.literal(RECOVERY_KEY_FORMAT),
  formatVersion: z.literal(RECOVERY_KEY_VERSION),
  /** The sharing service the key belongs to. */
  service: z.url(),
  /** The book's identity on that service, not its portable identity. */
  bookId: z.uuid(),
  portableBookId: z.string().min(1).max(PORTABLE_ID_MAX_LENGTH),
  /** Shown to help the author recognize the file; it grants nothing. */
  bookTitle: z.string().max(500),
  createdAt: z.iso.datetime(),
  key: secretSchema,
});
export type RecoveryKey = z.infer<typeof keyFileSchema>;
export type RecoveryKeyFields = Omit<RecoveryKey, "format" | "formatVersion">;

export type KeyFileReading =
  | { kind: "key"; key: RecoveryKey }
  | { kind: "problem"; problem: "not-a-key" | "newer-key" | "damaged-key" };

/** The key file's text: readable JSON, so an author can see what it is. */
export function encodeRecoveryKey(fields: RecoveryKeyFields): string {
  const file: RecoveryKey = keyFileSchema.parse({
    format: RECOVERY_KEY_FORMAT,
    formatVersion: RECOVERY_KEY_VERSION,
    ...fields,
  });
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Validate a chosen file's text without trusting any of it. */
export function readRecoveryKey(text: string): KeyFileReading {
  if (new TextEncoder().encode(text).length > RECOVERY_KEY_MAX_BYTES)
    return { kind: "problem", problem: "not-a-key" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { kind: "problem", problem: "not-a-key" };
  }
  const envelope = z
    .looseObject({ format: z.literal(RECOVERY_KEY_FORMAT) })
    .safeParse(parsed);
  if (!envelope.success) return { kind: "problem", problem: "not-a-key" };
  const version = z
    .looseObject({ formatVersion: z.number() })
    .safeParse(parsed);
  if (version.success && version.data.formatVersion > RECOVERY_KEY_VERSION)
    return { kind: "problem", problem: "newer-key" };
  const key = keyFileSchema.safeParse(parsed);
  return key.success
    ? { kind: "key", key: key.data }
    : { kind: "problem", problem: "damaged-key" };
}

/** A file name the author can recognize later, without unsafe characters. */
export function recoveryKeyFileName(bookTitle: string): string {
  const base =
    bookTitle
      .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "Untitled book";
  return `${base} recovery key${RECOVERY_KEY_EXTENSION}`;
}
