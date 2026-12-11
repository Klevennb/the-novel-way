import { savedWritingBookSchema, bookAssetIds } from "../../features/book";
import { assetMetadataSchema } from "../../features/media";
import {
  cleanupTotal,
  recoveryRecordSchema,
  unreachablePictures,
  type PictureCleanup,
  type StorageEstimate,
  type StorageMaintenance,
  type StoredPicture,
} from "../../features/recovery";
import { WritingDatabase, WRITING_DATABASE_NAME } from "./writing-database";
import { stageSchema } from "./backup-repository";

const unreadable = () =>
  new Error(
    "Some stored book data could not be read, so no picture files were removed. Download a full backup or recovery copy first.",
  );

/**
 * Reclaims picture files only inside one transaction that also reads every
 * reference, so a concurrent save cannot start using a file being removed.
 * Any unreadable record stops cleanup entirely.
 */
export class BrowserStorageMaintenance implements StorageMaintenance {
  private readonly db: WritingDatabase;
  constructor(
    name = WRITING_DATABASE_NAME,
    private readonly storage:
      Pick<StorageManager, "estimate"> | undefined = globalThis.navigator
      ?.storage,
  ) {
    this.db = new WritingDatabase(name);
  }
  async estimate(): Promise<StorageEstimate | null> {
    if (!this.storage) return null;
    const { usage, quota } = await this.storage.estimate();
    return usage === undefined || quota === undefined ? null : { usage, quota };
  }
  /** Every picture any stored dataset, restore point or stage refers to. */
  private async referenced(): Promise<Set<string>> {
    const ids = new Set<string>();
    const add = (raw: unknown) => {
      const parsed = savedWritingBookSchema.safeParse(raw);
      if (!parsed.success) throw unreadable();
      for (const id of bookAssetIds(parsed.data.book)) ids.add(id);
    };
    for (const row of await this.db.books.toArray()) add(row.payload);
    for (const row of await this.db.recovery.toArray()) {
      const record = recoveryRecordSchema.safeParse(row.payload);
      if (!record.success) throw unreadable();
      add(record.data.saved);
    }
    for (const row of await this.db.stages.toArray()) {
      const stage = stageSchema.safeParse(row.payload);
      if (!stage.success) throw unreadable();
      add(stage.data.snapshot.active);
      stage.data.snapshot.recovery.forEach((record) => add(record.saved));
      if (stage.data.baseline) add(stage.data.baseline);
    }
    return ids;
  }
  private async unreachable(now: string): Promise<StoredPicture[]> {
    const referenced = await this.referenced();
    const stored: StoredPicture[] = [];
    for (const row of await this.db.assets.toArray()) {
      const metadata = assetMetadataSchema.safeParse(row.metadata);
      if (!metadata.success) throw unreadable();
      stored.push({
        id: row.id,
        addedAt: metadata.data.addedAt,
        bytes: row.original.byteLength + row.display.byteLength,
      });
    }
    return unreachablePictures(stored, referenced, now);
  }
  async unusedPictures(now: string): Promise<PictureCleanup> {
    return this.db.transaction("r", this.db.tables, async () =>
      cleanupTotal(await this.unreachable(now)),
    );
  }
  async reclaimPictures(now: string): Promise<PictureCleanup> {
    return this.db.transaction("rw", this.db.tables, async () => {
      const unreachable = await this.unreachable(now);
      await this.db.assets.bulkDelete(unreachable.map((picture) => picture.id));
      return cleanupTotal(unreachable);
    });
  }
  close(): void {
    this.db.close();
  }
}
