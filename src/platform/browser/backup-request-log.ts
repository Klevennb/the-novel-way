import {
  backupRequestSchema,
  type BackupRequest,
  type BackupRequestLog,
} from "../../features/recovery";

const BACKUP_REQUEST_KEY = "the-novel-way-backup-request-v1";
const entryKey = (entryId: string) =>
  `${BACKUP_REQUEST_KEY}:entry:${encodeURIComponent(entryId)}`;
export function createBrowserBackupRequestLog(selection: {
  readonly entryId?: string;
  readonly usesLegacySlot: boolean;
}): BackupRequestLog {
  return {
    read() {
      if (!selection.entryId) return null;
      return (
        readRequest(entryKey(selection.entryId)) ??
        (selection.usesLegacySlot ? readRequest(BACKUP_REQUEST_KEY) : null)
      );
    },
    record(request) {
      if (selection.entryId)
        recordRequest(entryKey(selection.entryId), request);
    },
  };
}

/**
 * Forget a permanently removed entry's reminder, and the original slot's
 * pre-library reminder when that entry used the slot.
 */
export function forgetBackupRequest(entryId: string, usedLegacySlot: boolean) {
  try {
    localStorage.removeItem(entryKey(entryId));
    if (usedLegacySlot) localStorage.removeItem(BACKUP_REQUEST_KEY);
  } catch (error) {
    // A leftover reminder names no content and cannot reach another novel.
    console.warn(
      "Could not forget a removed novel's backup reminder",
      error instanceof Error ? error.name : "Unknown error",
    );
  }
}

/**
 * Backup requests are reminder metadata for this browser, not book content,
 * so they live in local storage outside every snapshot and backup.
 */
function readRequest(key: string): BackupRequest | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = backupRequestSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch (error) {
    console.warn(
      "Backup reminder state unavailable",
      error instanceof Error ? error.name : "Unknown error",
    );
    return null;
  }
}
function recordRequest(key: string, request: BackupRequest): void {
  try {
    localStorage.setItem(
      key,
      JSON.stringify(backupRequestSchema.parse(request)),
    );
  } catch (error) {
    // Only the reminder is affected; the requested download still proceeds.
    console.warn(
      "Could not remember the backup request",
      error instanceof Error ? error.name : "Unknown error",
    );
  }
}
export const browserBackupRequestLog: BackupRequestLog = {
  read: () => readRequest(BACKUP_REQUEST_KEY),
  record: (request) => recordRequest(BACKUP_REQUEST_KEY, request),
};
