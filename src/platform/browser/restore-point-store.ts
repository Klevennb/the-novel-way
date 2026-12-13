import { z } from "zod";
import {
  savedWritingBookSchema,
  type SavedWritingBook,
} from "../../features/book";
import {
  RESTORE_POINT_REASONS,
  MAX_RECOVERY_RECORDS,
  checkpointDue,
  expiredPoints,
  recoveryRecordSchema,
  sameSavedBook,
  type CheckpointResult,
  type PointInfo,
  type RecoveryRecord,
  type RestorePointStore,
  type SafetyReason,
} from "../../features/recovery";
import { WritingDatabase, WRITING_DATABASE_NAME } from "./writing-database";
import { stageSchema } from "./backup-repository";
import { associate, dissociate, ensureSlot, ownerOf } from "./library-records";

/**
 * Enough of a stored point to apply retention without validating its whole
 * book. A point that does not even match this is never expired.
 */
const pointInfoSchema = z.looseObject({
  id: z.string().min(1),
  createdAt: z.iso.datetime(),
  reason: z.enum(RESTORE_POINT_REASONS).optional(),
  saved: z.looseObject({
    book: z.looseObject({
      id: z.string().min(1),
      reportingTimeZone: z.string().min(1),
    }),
  }),
});

export type CheckpointFault = "before-prune";
export interface RestorePointOptions {
  /** Test hook inside the checkpoint transaction; a throw aborts it. */
  fault?(point: CheckpointFault): void;
}

/**
 * Restore points in the writing database's `recovery` store. Checkpoints
 * run in their own transaction after a save commits, so a failed checkpoint
 * never fails or rolls back the save it follows.
 */
export class BrowserRestorePoints implements RestorePointStore {
  private readonly db: WritingDatabase;
  constructor(
    name = WRITING_DATABASE_NAME,
    private readonly options: RestorePointOptions = {},
  ) {
    this.db = new WritingDatabase(name);
  }
  async history(): Promise<RecoveryRecord[]> {
    return this.db.transaction("r", this.db.recovery, async () =>
      (await this.db.recovery.toArray()).map((row) =>
        recoveryRecordSchema.parse(row.payload),
      ),
    );
  }
  /** Retained entries the backup format counts, including staged history. */
  private async retainedCount(): Promise<number> {
    const ids = new Set(await this.db.recovery.toCollection().primaryKeys());
    for (const row of await this.db.stages.toArray()) {
      const stage = stageSchema.parse(row.payload);
      ids.add(row.id);
      for (const record of stage.snapshot.recovery) ids.add(record.id);
    }
    return ids.size;
  }
  async checkpoint(now: string): Promise<CheckpointResult> {
    return this.db.transaction("rw", this.db.tables, async () => {
      const raw = await this.db.readActive();
      const parsed = savedWritingBookSchema.safeParse(raw);
      if (raw === null || !parsed.success) return "unavailable";
      const points: PointInfo[] = [];
      for (const row of await this.db.recovery.toArray()) {
        const info = pointInfoSchema.safeParse(row.payload);
        if (info.success) points.push(info.data);
      }
      let result: CheckpointResult = "unchanged";
      if (checkpointDue(points, parsed.data, now)) {
        const id = crypto.randomUUID();
        const record = recoveryRecordSchema.parse({
          id,
          createdAt: now,
          saved: parsed.data,
          reason: "automatic",
        });
        const expiring = expiredPoints([...points, record], now);
        const count = (await this.retainedCount()) + 1 - expiring.length;
        if (count > MAX_RECOVERY_RECORDS) result = "full";
        else {
          await this.db.recovery.add({ id, payload: record });
          await this.associateWithSlot(id, record);
          points.push(record);
          result = "created";
        }
      }
      this.options.fault?.("before-prune");
      const expired = expiredPoints(points, now);
      await this.db.recovery.bulkDelete(expired);
      await dissociate(this.db.libraryTables, "recovery", expired);
      return result;
    });
  }
  async pin(
    expected: SavedWritingBook,
    reason: SafetyReason,
    now: string,
  ): Promise<string> {
    return this.db.transaction("rw", this.db.tables, async () => {
      const saved = savedWritingBookSchema.parse(await this.db.readActive());
      if (!sameSavedBook(saved, expected))
        throw new Error(
          "The saved book changed before it could be preserved. Nothing was restored; try again.",
        );
      if ((await this.retainedCount()) + 1 > MAX_RECOVERY_RECORDS)
        throw new Error(
          "The restore point history is full. Remove pinned points you no longer need, or download a full backup, before restoring.",
        );
      const id = crypto.randomUUID();
      const record = recoveryRecordSchema.parse({
        id,
        createdAt: now,
        saved,
        reason,
      });
      await this.db.recovery.add({ id, payload: record });
      await this.associateWithSlot(id, record);
      return id;
    });
  }
  async remove(id: string): Promise<void> {
    await this.db.transaction("rw", this.db.tables, async () => {
      if (!(await this.db.recovery.get(id)))
        throw new Error(
          "This restore point is no longer stored here. It may belong to an interrupted restore; review that restore instead.",
        );
      await this.db.recovery.delete(id);
      await dissociate(this.db.libraryTables, "recovery", [id]);
    });
  }
  private async associateWithSlot(id: string, record: unknown) {
    const tables = this.db.libraryTables;
    const entry = await ensureSlot(tables, {
      origin: "migrated",
      now: new Date().toISOString(),
      newId: () => crypto.randomUUID(),
    });
    await associate(tables, "recovery", id, ownerOf("recovery", record, entry));
  }
  close(): void {
    this.db.close();
  }
}
