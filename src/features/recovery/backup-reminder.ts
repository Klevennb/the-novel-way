import { z } from "zod";
import type { SavedWritingBook } from "../book";

/**
 * The last full backup download this browser was asked for. It records a
 * request, not a verified file: browsers do not report whether a download
 * was kept.
 */
export const backupRequestSchema = z.strictObject({
  bookId: z.string().min(1),
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  requestedAt: z.iso.datetime(),
});
export type BackupRequest = z.infer<typeof backupRequestSchema>;

/** Remembers backup requests outside the book, per browser. */
export interface BackupRequestLog {
  read(): BackupRequest | null;
  record(request: BackupRequest): void;
}

export const BACKUP_REMINDER_HOURS = 24;
const HOUR_MS = 60 * 60 * 1000;

export type BackupReminder =
  { kind: "none" } | { kind: "due"; lastRequestedAt: string | null };

/**
 * Remind gently once the book has changed since its last backup request and
 * a day has passed since that request (or since the book was created).
 */
export function backupReminder(
  saved: SavedWritingBook,
  request: BackupRequest | null,
  now: string,
): BackupReminder {
  const own = request?.bookId === saved.book.id ? request : null;
  const changed = own ? saved.revision > own.revision : saved.revision > 0;
  const since = own?.requestedAt ?? saved.book.createdAt;
  if (
    !changed ||
    Date.parse(now) - Date.parse(since) < BACKUP_REMINDER_HOURS * HOUR_MS
  )
    return { kind: "none" };
  return { kind: "due", lastRequestedAt: own?.requestedAt ?? null };
}

export function reminderText(reminder: BackupReminder): string {
  if (reminder.kind === "none") return "";
  const last = reminder.lastRequestedAt
    ? `since your last backup download request on ${reminder.lastRequestedAt.slice(0, 10)}`
    : "and no full backup download has been requested in this browser";
  return `Your book has changed ${last}. When convenient, download a full backup and keep it outside this browser. Restore points stay in this browser and are lost if its data is cleared.`;
}

/**
 * The short form shown beside the save status while a backup is due. It
 * stays brief because the save bar stays in view; the full reminder text is
 * in the Book backup section.
 */
export function reminderNotice(reminder: BackupReminder): string {
  if (reminder.kind === "none") return "";
  return reminder.lastRequestedAt
    ? `Backup due (last ${reminder.lastRequestedAt.slice(0, 10)}).`
    : "Backup due.";
}
