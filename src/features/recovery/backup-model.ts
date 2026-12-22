import { z } from "zod";
import {
  savedWritingBookSchema,
  allChapters,
  bookAssetIds,
  type SavedWritingBook,
  type WritingObservation,
} from "../book";
import type { DocumentVersion } from "../manuscript/content";
import { pictureAssetSchema } from "../media";
import { readingStateSchema } from "../reader";
import { printLayoutSchema } from "../print/content";

const MIB = 1024 * 1024;
/**
 * Packages are read whole in memory. These bounds fit a picture-rich novel
 * (dozens of phone photos) while keeping decoding memory predictable.
 */
export const MAX_BACKUP_BYTES = 256 * MIB;
export const MAX_EXPANDED_BYTES = 384 * MIB;
export const MAX_BACKUP_ENTRIES = 4096;
/** Retained recovery records, unchanged since format 1. */
export const MAX_RECOVERY_RECORDS = 254;
/** Entries left after the manifest, book and recovery records; two each. */
export const MAX_BACKUP_ASSETS = Math.floor(
  (MAX_BACKUP_ENTRIES - 2 - MAX_RECOVERY_RECORDS) / 2,
);
export const mebibytes = (bytes: number) => `${bytes / MIB} MiB`;

/**
 * Why a restore point exists. Automatic points form the rolling history;
 * every other reason is a safety point, pinned until explicitly removed.
 * Records without a reason predate ticket 26: all were safety copies.
 */
export const RESTORE_POINT_REASONS = [
  "automatic",
  "pre-restore",
  "pre-replacement",
  "pre-chapter-recovery",
  "pre-migration",
] as const;
export type RestorePointReason = (typeof RESTORE_POINT_REASONS)[number];
export const recoveryRecordSchema = z.strictObject({
  id: z
    .string()
    .uuid()
    .regex(/^[0-9a-f-]+$/),
  createdAt: z.iso.datetime(),
  saved: savedWritingBookSchema,
  reason: z.enum(RESTORE_POINT_REASONS).optional(),
});
/**
 * A complete book state plus retained history. `assets` carries picture
 * files; it may be omitted when the destination already holds them, such as
 * when restoring a locally retained copy. `reading` is the active book's
 * scrolling-reader settings and place, when any were remembered, and `print`
 * its print layout, when one was chosen.
 */
export const backupSnapshotSchema = z
  .strictObject({
    active: savedWritingBookSchema,
    recovery: z.array(recoveryRecordSchema).max(MAX_RECOVERY_RECORDS),
    assets: z.array(pictureAssetSchema).max(MAX_BACKUP_ASSETS).optional(),
    reading: readingStateSchema.optional(),
    print: printLayoutSchema.optional(),
  })
  .superRefine((snapshot, context) => {
    const issue = (message: string) =>
      context.addIssue({ code: "custom", message });
    if (
      new Set(snapshot.recovery.map((item) => item.id)).size !==
      snapshot.recovery.length
    )
      issue("Duplicate recovery identity.");
    const assets = snapshot.assets ?? [];
    if (
      new Set(assets.map((asset) => asset.metadata.id)).size !== assets.length
    )
      issue("Duplicate picture identity.");
  });
export type BackupSnapshot = z.infer<typeof backupSnapshotSchema>;
export type RecoveryRecord = z.infer<typeof recoveryRecordSchema>;
export function coverDetails(snapshot: BackupSnapshot): string[] {
  const cover = snapshot.active.book.cover;
  if (!cover) return [];
  return [
    "assetId" in cover
      ? "Custom cover included."
      : "Cover image omitted: " + cover.omitted.name + ".",
  ];
}

export function hasCover(
  snapshot: Pick<BackupSnapshot, "active" | "recovery">,
) {
  return (
    !!snapshot.active.book.cover ||
    snapshot.recovery.some((record) => !!record.saved.book.cover)
  );
}

/**
 * The newest document version in the active book and every retained copy,
 * including trash: 3 when any chapter cites a citation, 2 when any has a
 * footnote, otherwise 1.
 */
export function snapshotDocumentVersion(
  snapshot: Pick<BackupSnapshot, "active" | "recovery">,
): DocumentVersion {
  const versions = [
    snapshot.active,
    ...snapshot.recovery.map((item) => item.saved),
  ].flatMap((saved) =>
    allChapters(saved.book).map((chapter) => chapter.document.version),
  );
  return versions.includes(3) ? 3 : versions.includes(2) ? 2 : 1;
}

/** Pictures referenced by the active book and every retained copy. */
export function snapshotAssetIds(
  snapshot: Pick<BackupSnapshot, "active" | "recovery">,
): Set<string> {
  const ids = new Set<string>();
  for (const saved of [
    snapshot.active,
    ...snapshot.recovery.map((item) => item.saved),
  ])
    for (const id of bookAssetIds(saved.book)) ids.add(id);
  return ids;
}

/** A portable package carries exactly the pictures its books refer to. */
export function requireCompleteAssets(snapshot: BackupSnapshot): void {
  const referenced = snapshotAssetIds(snapshot);
  const carried = new Set(
    (snapshot.assets ?? []).map((asset) => asset.metadata.id),
  );
  if (
    referenced.size !== carried.size ||
    [...referenced].some((id) => !carried.has(id))
  )
    throw new Error(
      "The backup's picture files do not match the pictures its book uses.",
    );
}

export interface RestoreCandidate {
  id: string;
  snapshot: BackupSnapshot;
}
export interface StageOptions {
  /** Destination as observed before the restore confirmation dialog opened. */
  reviewed?: WritingObservation;
  /** Why the current book's safety copy is made; defaults to "pre-restore". */
  reason?: Exclude<RestorePointReason, "automatic">;
  /**
   * The saved book the author verified an external backup of. Staging
   * refuses, before pinning anything, unless the active book still equals it.
   * `null` admits only an installation with no book at all.
   */
  expected?: SavedWritingBook | null;
}
/** Staging into an empty installation found that a book now exists. */
export class ExistingBookError extends Error {
  constructor() {
    super(
      "A book now exists in this browser, so nothing was imported. Reload to open it; importing over a book needs a checked full backup first.",
    );
    this.name = "ExistingBookError";
  }
}
export interface BackupRepository {
  snapshot(): Promise<BackupSnapshot | null>;
  /** Retained recovery copies, without reading any picture files. */
  history(): Promise<RecoveryRecord[]>;
  stage(snapshot: BackupSnapshot, options?: StageOptions): Promise<string>;
  activate(id: string): Promise<void>;
  candidates(): Promise<RestoreCandidate[]>;
}
