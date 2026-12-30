import { z } from "zod";
import { normalTimestamp } from "./round-deadline";

/**
 * The sharing service's request and response shapes, version 1. The service
 * validates requests with these schemas and the app validates responses, so
 * neither trusts the other. This module depends only on zod, so the service
 * can import it directly.
 */

/** 32 random bytes, base64url, for author credentials and personal links. */
export const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const secretSchema = z.string().regex(SECRET_PATTERN);
/** Crockford base32 without separators: 20 characters, 100 bits. */
export const ACTIVATION_CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{20}$/;
export const activationCodeSchema = z.string().regex(ACTIVATION_CODE_PATTERN);
export const PORTABLE_ID_MAX_LENGTH = 200;
const portableIdSchema = z.string().min(1).max(PORTABLE_ID_MAX_LENGTH);
const timestampSchema = z.iso.datetime();
/** A closing date, normalized so the service can compare it as text. */
export const deadlineSchema = timestampSchema.transform(normalTimestamp);

export const activationRequestSchema = z.strictObject({
  code: activationCodeSchema,
  installation: secretSchema,
});
export const enableBookRequestSchema = z.strictObject({
  bookId: z.uuid(),
  portableBookId: portableIdSchema,
  recoveryKey: secretSchema,
  grant: secretSchema,
});
export const recoverBookRequestSchema = z.strictObject({
  portableBookId: portableIdSchema,
  recoveryKey: secretSchema,
  grant: secretSchema,
});
export const replaceKeyRequestSchema = z.strictObject({
  recoveryKey: secretSchema,
});
export type ActivationRequest = z.infer<typeof activationRequestSchema>;
export type EnableBookRequest = z.infer<typeof enableBookRequestSchema>;
export type RecoverBookRequest = z.infer<typeof recoverBookRequestSchema>;

export const activationSchema = z.strictObject({
  activatedAt: timestampSchema,
});

/** Lowercase hex SHA-256: how a round names each part it stores. */
export const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const sha256Schema = z.string().regex(SHA256_PATTERN);
/** Long enough for a descriptive name; short enough for any list. */
export const ROUND_NAME_MAX_LENGTH = 120;
/** The largest round manifest: about 1,000 chapters and their pictures. */
export const MAX_MANIFEST_BYTES = 256 * 1024;
/** D1 rejects rows over 2,000,000 bytes; leave room for the key columns. */
export const MAX_CHAPTER_BYTES = 1_900_000;
/** Well below KV's 25 MiB value limit; display pictures are far smaller. */
export const MAX_PICTURE_BYTES = 20 * 1024 * 1024;
export const MAX_ROUND_CHAPTERS = 1000;
export const MAX_ROUND_PICTURES = 2000;
/** Pictures are shared as their display renditions, which are JPEG or PNG. */
export const SHARED_PICTURE_TYPES = ["image/jpeg", "image/png"] as const;
export const CHAPTER_MEDIA_TYPE = "application/json";
const ASSET_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

/** Normalize a round name the way both sides compare it for uniqueness. */
export const roundNameKey = (name: string) => name.trim().toLowerCase();
export const roundNameSchema = z
  .string()
  .max(ROUND_NAME_MAX_LENGTH * 2)
  .transform((name) => name.trim())
  .pipe(z.string().min(1).max(ROUND_NAME_MAX_LENGTH));

/**
 * One chapter of a shared version. Its content is a separate part, named by
 * the SHA-256 of its bytes; position is its place in the whole manuscript,
 * kept outside the content so inserting a chapter re-uploads nothing.
 */
export const manifestChapterSchema = z.strictObject({
  id: z.string().min(1).max(200),
  title: z.string().max(10_000),
  position: count,
  words: count,
  sha256: sha256Schema,
  size: z.number().int().positive().max(MAX_CHAPTER_BYTES),
});
export const manifestPictureSchema = z.strictObject({
  assetId: z.string().regex(ASSET_ID_PATTERN),
  sha256: sha256Schema,
  mediaType: z.enum(SHARED_PICTURE_TYPES),
  size: z.number().int().positive().max(MAX_PICTURE_BYTES),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
/** What every round offers readers for now: private feedback, no PDFs. */
export const roundSettingsSchema = z.strictObject({
  feedback: z.literal("private"),
  pdf: z.literal("disabled"),
});
const distinct = <T>(items: readonly T[], key: (item: T) => string) =>
  new Set(items.map(key)).size === items.length;
export const versionManifestSchema = z
  .strictObject({
    title: z.string().max(10_000),
    chapters: z.array(manifestChapterSchema).min(1).max(MAX_ROUND_CHAPTERS),
    pictures: z.array(manifestPictureSchema).max(MAX_ROUND_PICTURES),
    settings: roundSettingsSchema,
  })
  .refine(
    (manifest) =>
      distinct(manifest.chapters, (chapter) => chapter.id) &&
      distinct(manifest.pictures, (picture) => picture.assetId),
    "A version names each chapter and picture once.",
  );
export type VersionManifest = z.infer<typeof versionManifestSchema>;
export type ManifestChapter = z.infer<typeof manifestChapterSchema>;
export type ManifestPicture = z.infer<typeof manifestPictureSchema>;

export const createRoundRequestSchema = z.strictObject({
  name: roundNameSchema,
  manifest: versionManifestSchema,
  /** Optional: readers lose access at this moment by the service's clock. */
  closesAt: deadlineSchema.nullable(),
});
export type CreateRoundRequest = z.input<typeof createRoundRequestSchema>;

const generalSettings = z.strictObject({
  revision: count,
  limit: count.positive(),
  paused: z.boolean(),
  approval: z.boolean().optional(),
});
export const generalSummarySchema = generalSettings.extend({ admitted: count });
export const generalChangeSchema = generalSettings.extend({
  /** Supply a new secret only to create or replace a link. */
  credential: secretSchema.optional(),
});
export const admissionSchema = z.strictObject({ roundId: z.uuid() });
export const generalOfferSchema = admissionSchema.extend({
  state: z.enum(["open", "full", "paused", "replaced"]),
  approval: z.boolean().optional(),
});
export type GeneralSummary = z.infer<typeof generalSummarySchema>;
export type GeneralChange = z.infer<typeof generalChangeSchema>;
export type GeneralOffer = z.infer<typeof generalOfferSchema>;

/**
 * `uploading` rounds are invisible to readers until every part has arrived
 * and the author publishes; `discarding` ones are being removed. Only `open`
 * rounds may ever be read, and `closed` ones keep the author's record.
 */
export const ROUND_STATES = [
  "uploading",
  "discarding",
  "open",
  "closed",
] as const;
export type RoundState = (typeof ROUND_STATES)[number];
export const sharedRoundSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  state: z.enum(ROUND_STATES),
  createdAt: timestampSchema,
  publishedAt: timestampSchema.nullable(),
  /** For a closed round, when it closed: by the author or at its deadline. */
  closedAt: timestampSchema.nullable(),
  /** The deadline in force; kept on a closed round as its history. */
  closesAt: timestampSchema.nullable(),
  reopenedAt: timestampSchema.nullable(),
  chapters: count,
  words: count,
  pictures: count,
  readers: count,
  pendingRequests: count.optional(),
  general: generalSummarySchema.optional(),
});
export type SharedRound = z.infer<typeof sharedRoundSchema>;
export const roundUploadSchema = z.strictObject({
  round: sharedRoundSchema,
  /** Parts the service still needs before the round can be published. */
  missing: z.array(sha256Schema),
});
export const roundAnswerSchema = z.strictObject({ round: sharedRoundSchema });
export const partStoredSchema = z.strictObject({ stored: sha256Schema });
export const roundDiscardedSchema = z.strictObject({ discarded: z.uuid() });
/** The author's record of a round: its first version, as published. */
export const roundRecordSchema = z.strictObject({
  round: sharedRoundSchema,
  manifest: versionManifestSchema,
});
/**
 * Set, move or remove an open round's deadline. `current` is the deadline
 * the author saw, so a change made meanwhile elsewhere is never overwritten.
 */
export const deadlineChangeSchema = z.strictObject({
  closesAt: deadlineSchema.nullable(),
  current: deadlineSchema.nullable(),
});
/** Reopen the closure the author saw, with an optional new deadline. */
export const reopenRequestSchema = z.strictObject({
  closesAt: deadlineSchema.nullable(),
  closedAt: deadlineSchema,
});
export type DeadlineChange = z.input<typeof deadlineChangeSchema>;
export type ReopenRequest = z.input<typeof reopenRequestSchema>;
export type RoundUpload = z.infer<typeof roundUploadSchema>;
export type RoundRecord = z.infer<typeof roundRecordSchema>;

export const READER_NAME_MAX_LENGTH = 120;
export const joinRequestSchema = z.strictObject({
  credential: secretSchema,
  displayName: z.string().trim().max(READER_NAME_MAX_LENGTH).default(""),
});
export const namedReaderSchema = z.strictObject({
  readerId: z.uuid(),
  name: z.string().trim().min(1).max(READER_NAME_MAX_LENGTH),
});
export const invitationSchema = namedReaderSchema.extend({
  credential: secretSchema,
});
export const readerAccessSchema = namedReaderSchema.extend({
  approved: z.literal(true).optional(),
  pseudonym: z.string().min(1).max(READER_NAME_MAX_LENGTH).optional(),
  roundId: z.uuid(),
  roundName: roundNameSchema,
  version: z.number().int().positive(),
  closesAt: timestampSchema.nullable(),
  manifest: versionManifestSchema,
});
export type Invitation = z.infer<typeof invitationSchema>;
export type ReaderAccess = z.infer<typeof readerAccessSchema>;

export const sharedBookSchema = z.strictObject({
  bookId: z.uuid(),
  enabledAt: timestampSchema,
  rounds: z.array(sharedRoundSchema),
});
export const keyReplacedSchema = z.strictObject({
  replacedAt: timestampSchema,
});
export type SharedBook = z.infer<typeof sharedBookSchema>;

/** Every refusal the service gives. None of them echoes a credential. */
export const SERVICE_ERRORS = [
  "invalid-request",
  "too-large",
  "not-found",
  "origin-not-allowed",
  "invalid-code",
  "code-spent",
  "not-activated",
  "book-exists",
  "no-access",
  "key-not-recognized",
  "wrong-book",
  "no-round",
  "round-exists",
  "round-name-taken",
  "parts-missing",
  "round-unpublished",
  "round-published",
  "round-closed",
  "round-changed",
  "deadline-passed",
  "link-paused",
  "link-full",
  "link-replaced",
  "link-changed",
  "request-changed",
  "unavailable",
] as const;
export type ServiceError = (typeof SERVICE_ERRORS)[number];
export const serviceErrorSchema = z.strictObject({
  error: z.enum(SERVICE_ERRORS),
});
/** The largest ordinary request body the service reads. */
export const MAX_REQUEST_BYTES = 4096;
