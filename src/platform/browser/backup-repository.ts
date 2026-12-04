import { z } from "zod";
import { savedWritingBookSchema } from "../../features/book";
import {
  backupSnapshotSchema,
  recoveryRecordSchema,
  MAX_RECOVERY_RECORDS,
  type BackupRepository,
  type BackupSnapshot,
  type RestoreCandidate,
} from "../../features/recovery";
import {
  WritingDatabase,
  WRITING_DATABASE_NAME,
  controlSchema,
} from "./writing-database";
import { publishWritingChange } from "./writing-signals";

const stageSchema = z.strictObject({
  snapshot: backupSnapshotSchema,
  baseline: savedWritingBookSchema.nullable(),
  control: controlSchema,
  createdAt: z.iso.datetime(),
});
export type BackupWritePoint =
  "after-safety" | "after-stage" | "before-switch" | "after-switch";
export interface BackupOptions {
  fault?(point: BackupWritePoint): void;
}

export class BrowserBackupRepository implements BackupRepository {
  private readonly db: WritingDatabase;
  constructor(
    name = WRITING_DATABASE_NAME,
    private readonly options: BackupOptions = {},
  ) {
    this.db = new WritingDatabase(name);
  }
  private async retained() {
    const records = (await this.db.recovery.toArray()).map((row) =>
      recoveryRecordSchema.parse(row.payload),
    );
    for (const row of await this.db.stages.toArray()) {
      const stage = stageSchema.parse(row.payload);
      records.push(
        {
          id: row.id,
          createdAt: stage.createdAt,
          saved: stage.snapshot.active,
        },
        ...stage.snapshot.recovery,
      );
    }
    const unique = new Map<string, (typeof records)[number]>();
    for (const record of records) {
      const prior = unique.get(record.id);
      if (prior && JSON.stringify(prior) !== JSON.stringify(record))
        throw new Error(
          "Recovery identity collision. Keep the package and download the existing recovery copies.",
        );
      unique.set(record.id, record);
    }
    return [...unique.values()];
  }
  async snapshot(): Promise<BackupSnapshot | null> {
    return this.db.transaction("r", this.db.tables, async () => {
      const active = await this.db.readActive();
      if (active === null) return null;
      const recovery = await this.retained();
      return backupSnapshotSchema.parse({ active, recovery });
    });
  }
  private async admitHistory(
    snapshot: BackupSnapshot,
    reservedRecords: number,
  ): Promise<void> {
    const recovery = await this.retained();
    for (const record of snapshot.recovery) {
      const existing = recovery.find((item) => item.id === record.id);
      if (existing && JSON.stringify(existing) !== JSON.stringify(record))
        throw new Error(
          "Recovery identity collision. The current book and package are preserved.",
        );
    }
    const incomingCount = snapshot.recovery.filter(
      (item) => !recovery.some((existing) => existing.id === item.id),
    ).length;
    if (
      recovery.length + incomingCount + reservedRecords >
      MAX_RECOVERY_RECORDS
    )
      throw new Error(
        "The recovery history exceeds this backup format's entry limit. Download existing copies before continuing; no history was removed.",
      );
  }
  async stage(raw: BackupSnapshot): Promise<string> {
    const snapshot = backupSnapshotSchema.parse(raw);
    // Pin a separate immutable safety copy before allocating incoming storage.
    const baseline = await this.db.transaction(
      "rw",
      this.db.tables,
      async () => {
        const raw = await this.db.readActive();
        const saved = raw === null ? null : savedWritingBookSchema.parse(raw);
        // Never prune history to make a package fit this format's entry limit.
        // Reserve room for the safety copy and incoming stage itself.
        await this.admitHistory(snapshot, saved ? 2 : 0);
        if (saved) {
          const id = crypto.randomUUID();
          await this.db.recovery.add({
            id,
            payload: { id, createdAt: new Date().toISOString(), saved },
          });
        }
        return { saved, control: await this.db.readControl() };
      },
    );
    this.options.fault?.("after-safety");
    const id = crypto.randomUUID();
    await this.db.transaction("rw", this.db.tables, async () => {
      await this.checkBaseline(baseline.saved, baseline.control);
      // A competing restore may have staged different history after our safety
      // transaction. Recheck admission atomically with this stage insertion.
      await this.admitHistory(snapshot, baseline.saved ? 1 : 0);
      await this.db.stages.add({
        id,
        payload: {
          snapshot,
          baseline: baseline.saved,
          control: baseline.control,
          createdAt: new Date().toISOString(),
        },
      });
      this.options.fault?.("after-stage");
    });
    return id;
  }
  private async checkBaseline(saved: unknown, control: unknown): Promise<void> {
    // Compare the same validated representation on both sides. Loading a
    // legacy book intentionally leaves its original stored bytes untouched.
    const canonical = savedWritingBookSchema.nullable();
    const current = canonical.parse(await this.db.readActive());
    const baseline = canonical.parse(saved);
    if (
      JSON.stringify(current) !== JSON.stringify(baseline) ||
      JSON.stringify(await this.db.readControl()) !== JSON.stringify(control)
    )
      throw new Error(
        "The saved book or editing control changed. Preview the package again to preserve the latest writing before restoring.",
      );
  }
  async activate(id: string): Promise<void> {
    await this.db.transaction("rw", this.db.tables, async () => {
      const row = await this.db.stages.get(id);
      if (!row)
        throw new Error(
          "The staged backup is unavailable. Choose the package again.",
        );
      const stage = stageSchema.parse(row.payload);
      await this.checkBaseline(stage.baseline, stage.control);
      const revision = (stage.baseline?.revision ?? -1) + 1;
      const generation = stage.control.generation + 1;
      if (!Number.isSafeInteger(revision) || !Number.isSafeInteger(generation))
        throw new Error(
          "Storage revision limit reached. Download a backup before continuing.",
        );
      for (const record of stage.snapshot.recovery) {
        const existing = await this.db.recovery.get(record.id);
        if (
          existing &&
          JSON.stringify(recoveryRecordSchema.parse(existing.payload)) !==
            JSON.stringify(record)
        )
          throw new Error(
            "Recovery identity collision. The original book and incoming package are preserved.",
          );
        await this.db.recovery.put({ id: record.id, payload: record });
      }
      this.options.fault?.("before-switch");
      await this.db.books.add({
        id,
        payload: { ...stage.snapshot.active, revision },
      });
      await this.db.heads.put({ id: "active", datasetId: id });
      // Revoke every old writer, including this page; claiming is explicit on reopen.
      await this.db.control.put({
        id: "active",
        payload: { owner: null, generation },
      });
      await this.db.stages.delete(id);
      this.options.fault?.("after-switch");
    });
    publishWritingChange(this.db.name);
  }
  async candidates(): Promise<RestoreCandidate[]> {
    return this.db.transaction("r", this.db.stages, async () =>
      (await this.db.stages.toArray()).map((row) => ({
        id: row.id,
        snapshot: stageSchema.parse(row.payload).snapshot,
      })),
    );
  }
  close(): void {
    this.db.close();
  }
}
