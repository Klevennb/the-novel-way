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
import { associate, dissociate } from "./library-records";
import { BookContext, type BookSelection } from "./book-context";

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
  entryId?: BookSelection;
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
  private readonly context: BookContext;
  constructor(
    name = WRITING_DATABASE_NAME,
    private readonly options: RestorePointOptions = {},
  ) {
    this.db = new WritingDatabase(name);
    this.context = new BookContext(this.db, options.entryId);
  }
  async history(): Promise<RecoveryRecord[]> {
    await this.context.prepare();
    return this.db.transaction("r", this.db.tables, async () =>
      (await this.context.rows("recovery")).map((row) =>
        recoveryRecordSchema.parse(row.payload),
      ),
    );
  }
  /** Retained entries the backup format counts, including staged history. */
  private async retainedCount(): Promise<number> {
    const ids = new Set(
      (await this.context.rows("recovery")).map(
        (row) => recoveryRecordSchema.parse(row.payload).id,
      ),
    );
    for (const row of await this.context.rows("stages")) {
      const stage = stageSchema.parse(row.payload);
      ids.add(row.id);
      for (const record of stage.snapshot.recovery) ids.add(record.id);
    }
    return ids.size;
  }
  async checkpoint(now: string): Promise<CheckpointResult> {
    await this.context.prepare();
    return this.db.transaction("rw", this.db.tables, async () => {
      const raw = await this.context.load();
      const parsed = savedWritingBookSchema.safeParse(raw);
      if (raw === null || !parsed.success) return "unavailable";
      const points: PointInfo[] = [];
      const recoveryRows = await this.context.rows("recovery");
      for (const row of recoveryRows) {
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
          await this.associateWithEntry(id);
          points.push(record);
          result = "created";
        }
      }
      this.options.fault?.("before-prune");
      const expired = expiredPoints(points, now);
      const expiredRows = recoveryRows
        .filter((row) => {
          const parsed = pointInfoSchema.safeParse(row.payload);
          return parsed.success && expired.includes(parsed.data.id);
        })
        .map((row) => row.id);
      await this.db.recovery.bulkDelete(expiredRows);
      await dissociate(this.db.libraryTables, "recovery", expiredRows);
      return result;
    });
  }
  async pin(
    expected: SavedWritingBook,
    reason: SafetyReason,
    now: string,
  ): Promise<string> {
    await this.context.prepare();
    return this.db.transaction("rw", this.db.tables, async () => {
      const saved = savedWritingBookSchema.parse(await this.context.load());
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
      await this.associateWithEntry(id);
      return id;
    });
  }
  async remove(id: string): Promise<void> {
    await this.context.prepare();
    await this.db.transaction("rw", this.db.tables, async () => {
      const row = (await this.context.rows("recovery")).find(
        (row) => recoveryRecordSchema.parse(row.payload).id === id,
      );
      if (!row)
        throw new Error(
          "This restore point is no longer stored here. It may belong to an interrupted restore; review that restore instead.",
        );
      await this.db.recovery.delete(row.id);
      await dissociate(this.db.libraryTables, "recovery", [row.id]);
    });
  }
  private async associateWithEntry(id: string) {
    const tables = this.db.libraryTables;
    const entry = await this.context.entry();
    if (!entry)
      throw new Error("The selected book is unavailable. Nothing was changed.");
    await associate(tables, "recovery", id, {
      kind: "entry",
      entryId: entry.id,
    });
  }
  close(): void {
    this.db.close();
  }
}
