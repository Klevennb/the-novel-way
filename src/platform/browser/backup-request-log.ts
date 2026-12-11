import {
  backupRequestSchema,
  type BackupRequest,
  type BackupRequestLog,
} from "../../features/recovery";

const BACKUP_REQUEST_KEY = "the-novel-way-backup-request-v1";

/**
 * Backup requests are reminder metadata for this browser, not book content,
 * so they live in local storage outside every snapshot and backup.
 */
export const browserBackupRequestLog: BackupRequestLog = {
  read(): BackupRequest | null {
    try {
      const raw = localStorage.getItem(BACKUP_REQUEST_KEY);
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
  },
  record(request: BackupRequest): void {
    try {
      localStorage.setItem(
        BACKUP_REQUEST_KEY,
        JSON.stringify(backupRequestSchema.parse(request)),
      );
    } catch (error) {
      // Only the reminder is affected; the requested download still proceeds.
      console.warn(
        "Could not remember the backup request",
        error instanceof Error ? error.name : "Unknown error",
      );
    }
  },
};
