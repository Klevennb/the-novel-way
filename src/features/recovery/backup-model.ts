import { z } from "zod";
import { savedWritingBookSchema, orderedChapters } from "../book";

export const MAX_BACKUP_BYTES = 16 * 1024 * 1024;
export const MAX_EXPANDED_BYTES = 32 * 1024 * 1024;
export const MAX_BACKUP_ENTRIES = 256;
export const MAX_RECOVERY_RECORDS = MAX_BACKUP_ENTRIES - 2;
export const recoveryRecordSchema = z.strictObject({
  id: z
    .string()
    .uuid()
    .regex(/^[0-9a-f-]+$/),
  createdAt: z.iso.datetime(),
  saved: savedWritingBookSchema,
});
export const backupSnapshotSchema = z
  .strictObject({
    active: savedWritingBookSchema,
    recovery: z.array(recoveryRecordSchema).max(MAX_RECOVERY_RECORDS),
  })
  .superRefine((snapshot, context) => {
    if (
      new Set(snapshot.recovery.map((item) => item.id)).size !==
      snapshot.recovery.length
    )
      context.addIssue({
        code: "custom",
        message: "Duplicate recovery identity.",
      });
    for (const saved of [
      snapshot.active,
      ...snapshot.recovery.map((item) => item.saved),
    ]) {
      if (
        [
          ...orderedChapters(saved.book),
          ...saved.book.trash.map((item) => item.chapter),
        ].some((chapter) =>
          chapter.document.blocks.some((block) => block.kind === "picture"),
        )
      )
        context.addIssue({
          code: "custom",
          message:
            "Required picture assets are unavailable in this writing schema.",
        });
    }
  });
export type BackupSnapshot = z.infer<typeof backupSnapshotSchema>;
export type RecoveryRecord = z.infer<typeof recoveryRecordSchema>;

export interface RestoreCandidate {
  id: string;
  snapshot: BackupSnapshot;
}
export interface BackupRepository {
  snapshot(): Promise<BackupSnapshot | null>;
  stage(snapshot: BackupSnapshot): Promise<string>;
  activate(id: string): Promise<void>;
  candidates(): Promise<RestoreCandidate[]>;
}
