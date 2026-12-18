import {
  backupRequestSchema,
  type BackupRequest,
  type BackupRequestLog,
} from "../../features/recovery";

const BACKUP_REQUEST_KEY = "the-novel-way-backup-request-v1";
export function createBrowserBackupRequestLog(selection: {
  readonly entryId?: string;
  readonly usesLegacySlot: boolean;
}): BackupRequestLog {
  return {
    read() {
      if (!selection.entryId) return null;
      const key = `${BACKUP_REQUEST_KEY}:entry:${encodeURIComponent(selection.entryId)}`;
      return (
        readRequest(key) ??
        (selection.usesLegacySlot ? readRequest(BACKUP_REQUEST_KEY) : null)
      );
    },
    record(request) {
      if (selection.entryId)
        recordRequest(
          `${BACKUP_REQUEST_KEY}:entry:${encodeURIComponent(selection.entryId)}`,
          request,
        );
    },
  };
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
