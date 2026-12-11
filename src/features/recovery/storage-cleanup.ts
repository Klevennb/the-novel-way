/**
 * A picture file stays at least this long after it was added, even when
 * nothing saved refers to it yet: an editor may hold an unsaved reference.
 */
export const PICTURE_GRACE_HOURS = 24;
/** Above this share of the browser's quota, cleanup choices are offered. */
export const STORAGE_PRESSURE_RATIO = 0.8;
const HOUR_MS = 60 * 60 * 1000;

export interface StoredPicture {
  id: string;
  addedAt: string;
  bytes: number;
}
export interface PictureCleanup {
  count: number;
  bytes: number;
}
export interface StorageEstimate {
  usage: number;
  quota: number;
}

/**
 * Pictures proven unreachable: no saved book, retained restore point, trash
 * entry or staged restore refers to them, and their grace period is over.
 */
export function unreachablePictures(
  stored: readonly StoredPicture[],
  referenced: ReadonlySet<string>,
  now: string,
): StoredPicture[] {
  const cutoff = Date.parse(now) - PICTURE_GRACE_HOURS * HOUR_MS;
  return stored.filter(
    (picture) =>
      !referenced.has(picture.id) && Date.parse(picture.addedAt) <= cutoff,
  );
}

export const cleanupTotal = (
  pictures: readonly StoredPicture[],
): PictureCleanup => ({
  count: pictures.length,
  bytes: pictures.reduce((total, picture) => total + picture.bytes, 0),
});

export type StoragePressure = "unknown" | "normal" | "high";
export function storagePressure(
  estimate: StorageEstimate | null,
): StoragePressure {
  if (!estimate || estimate.quota <= 0) return "unknown";
  return estimate.usage / estimate.quota >= STORAGE_PRESSURE_RATIO
    ? "high"
    : "normal";
}

export const megabytes = (bytes: number) =>
  `${(bytes / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 })} MB`;

/** Explicit storage cleanup; nothing here runs without the author asking. */
export interface StorageMaintenance {
  estimate(): Promise<StorageEstimate | null>;
  unusedPictures(now: string): Promise<PictureCleanup>;
  reclaimPictures(now: string): Promise<PictureCleanup>;
}
