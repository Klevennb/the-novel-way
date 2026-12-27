import { z } from "zod";

/**
 * The sharing service's request and response shapes, version 1. The service
 * validates requests with these schemas and the app validates responses, so
 * neither trusts the other. This module depends only on zod, so the service
 * can import it directly.
 */

/** 32 random bytes, base64url: an installation credential, grant or recovery key. */
export const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const secretSchema = z.string().regex(SECRET_PATTERN);
/** Crockford base32 without separators: 20 characters, 100 bits. */
export const ACTIVATION_CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{20}$/;
export const activationCodeSchema = z.string().regex(ACTIVATION_CODE_PATTERN);
export const PORTABLE_ID_MAX_LENGTH = 200;
const portableIdSchema = z.string().min(1).max(PORTABLE_ID_MAX_LENGTH);
const timestampSchema = z.iso.datetime();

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
export const roundSummarySchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  createdAt: timestampSchema,
});
export const sharedBookSchema = z.strictObject({
  bookId: z.uuid(),
  enabledAt: timestampSchema,
  rounds: z.array(roundSummarySchema),
});
export const keyReplacedSchema = z.strictObject({
  replacedAt: timestampSchema,
});
export type SharedBook = z.infer<typeof sharedBookSchema>;
export type RoundSummary = z.infer<typeof roundSummarySchema>;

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
  "unavailable",
] as const;
export type ServiceError = (typeof SERVICE_ERRORS)[number];
export const serviceErrorSchema = z.strictObject({
  error: z.enum(SERVICE_ERRORS),
});
/** The largest request body the service reads. */
export const MAX_REQUEST_BYTES = 4096;
