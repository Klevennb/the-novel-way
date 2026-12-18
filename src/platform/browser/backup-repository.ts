import { z } from "zod";
import { savedWritingBookSchema } from "../../features/book";
import {
  backupSnapshotSchema,
  recoveryRecordSchema,
  snapshotAssetIds,
  MAX_RECOVERY_RECORDS,
  ExistingBookError,
  OutdatedBackupError,
  sameSavedBook,
  type BackupRepository,
  type StageOptions,
  type BackupSnapshot,
  type RestoreCandidate,
} from "../../features/recovery";
import { verifyPictureAsset, type PictureAsset } from "../../features/media";
import { openReadingState } from "../../features/reader";
import { openPrintLayout } from "../../features/print/content";
import {
  WritingDatabase,
  WRITING_DATABASE_NAME,
  controlSchema,
} from "./writing-database";
import { publishWritingChange } from "./writing-signals";
import {
  associate,
  dissociate,
  registerSlot,
  ownerOf,
} from "./library-records";
import { BookContext } from "./book-context";
import { writeCatalogSummary } from "./catalog-summary";

export const stageSchema = z.strictObject({
  snapshot: backupSnapshotSchema,
  baseline: savedWritingBookSchema.nullable(),
  control: controlSchema,
  createdAt: z.iso.datetime(),
});
export type BackupWritePoint =
  "after-safety" | "after-stage" | "before-switch" | "after-switch";
export interface BackupOptions {
  entryId?: string;
  /**
   * Test hook at each write point. Only "after-safety" lies between
   * transactions, so only there may it return a promise that is awaited.
   */
  fault?(point: BackupWritePoint): void | Promise<void>;
}

export class BrowserBackupRepository implements BackupRepository {
  private readonly db: WritingDatabase;
  private readonly context: BookContext;
  constructor(
    name = WRITING_DATABASE_NAME,
    private readonly options: BackupOptions = {},
  ) {
    this.db = new WritingDatabase(name);
    this.context = new BookContext(this.db, options.entryId);
  }
  private async retained(legacy = false) {
    const records = (await this.context.rows("recovery", legacy)).map((row) =>
      recoveryRecordSchema.parse(row.payload),
    );
    for (const row of await this.context.rows("stages", legacy)) {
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
  async history() {
    await this.context.prepare();
    return this.db.transaction("r", this.db.tables, async () =>
      this.retained(),
    );
  }
  /** Older replaced books remain available separately, never in this backup. */
  async legacyHistory() {
    await this.context.prepare();
    return this.db.transaction("r", this.db.tables, async () =>
      this.retained(true),
    );
  }
  async legacyCandidates(): Promise<RestoreCandidate[]> {
    await this.context.prepare();
    return this.db.transaction("r", this.db.tables, async () =>
      (await this.context.rows("stages", true)).map((row) => ({
        id: row.id,
        snapshot: stageSchema.parse(row.payload).snapshot,
      })),
    );
  }
  /**
   * The active book, all retained history and every picture any of them
   * uses, read in one transaction so pictures match the books exactly.
   */
  async snapshot(): Promise<BackupSnapshot | null> {
    await this.context.prepare();
    return this.db.transaction("r", this.db.tables, async () => {
      const active = await this.context.load();
      if (active === null) return null;
      const recovery = await this.retained();
      const books = backupSnapshotSchema.parse({ active, recovery });
      const assets: PictureAsset[] = [];
      for (const id of snapshotAssetIds(books)) {
        const asset = await this.db.readAsset(id);
        if (!asset)
          throw new Error(
            "A picture file is missing from this browser's storage, so a complete backup cannot be made. Nothing was changed.",
          );
        assets.push(asset);
      }
      // Unreadable reading state is not backed up; the reader shows that.
      const reading = openReadingState(
        (
          await this.db.reading.get(
            await this.presentationKey(books.active.book.id),
          )
        )?.payload,
      );
      // Likewise an unreadable print layout; the print page shows that.
      const print = openPrintLayout(
        (
          await this.db.print.get(
            await this.presentationKey(books.active.book.id),
          )
        )?.payload,
      );
      return backupSnapshotSchema.parse({
        ...books,
        ...(assets.length ? { assets } : {}),
        ...(reading.kind === "stored" ? { reading: reading.state } : {}),
        ...(print.kind === "stored" ? { print: print.layout } : {}),
      });
    });
  }
  /** Every picture the staged books use must now be stored locally. */
  private async requireStoredAssets(
    snapshot: Pick<BackupSnapshot, "active" | "recovery">,
  ): Promise<void> {
    if ((await this.db.missingAssets(snapshotAssetIds(snapshot))).length)
      throw new Error(
        "A picture file required by this backup is unavailable. The current book is preserved; choose a complete full backup.",
      );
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
  async stage(
    raw: BackupSnapshot,
    options: StageOptions = {},
  ): Promise<string> {
    await this.context.prepare();
    const { assets: incoming = [], ...snapshot } =
      backupSnapshotSchema.parse(raw);
    // Hash checks are asynchronous, so they finish before any transaction.
    const assets: PictureAsset[] = [];
    for (const asset of incoming) assets.push(await verifyPictureAsset(asset));
    // Pin a separate immutable safety copy before allocating incoming storage.
    const baseline = await this.db.transaction(
      "rw",
      this.db.tables,
      async () => {
        const raw = options.reviewed
          ? await this.checkBaseline(
              options.reviewed.raw,
              options.reviewed.control,
            )
          : await this.context.load();
        // An import into an empty installation must not replace a book that
        // another tab created meanwhile, even an unreadable one.
        if (options.expected === null && raw !== null)
          throw new ExistingBookError();
        const saved = raw === null ? null : savedWritingBookSchema.parse(raw);
        // Replacement is authorized only for the revision the author verified
        // an external backup of; later edits need renewed preservation.
        if (
          options.expected &&
          (!saved || !sameSavedBook(saved, options.expected))
        )
          throw new OutdatedBackupError();
        // Never prune history to make a package fit this format's entry limit.
        // Reserve room for the safety copy and incoming stage itself.
        await this.admitHistory(snapshot, saved ? 2 : 0);
        if (saved) {
          const id = crypto.randomUUID();
          const payload = {
            id,
            createdAt: new Date().toISOString(),
            // Keep the exact old schema readable, not just its in-memory
            // normalization. Readers still validate before using it.
            saved: raw,
            reason: options.reason ?? "pre-restore",
          };
          await this.db.recovery.add({ id, payload });
          await this.associateWithEntry("recovery", id);
          const safety = await this.db.recovery.get(id);
          const verified = recoveryRecordSchema.parse(safety?.payload);
          const original = z
            .object({ saved: z.unknown() })
            .parse(safety?.payload);
          if (
            !sameSavedBook(verified.saved, saved) ||
            JSON.stringify(original.saved) !== JSON.stringify(raw)
          )
            throw new Error(
              "The safety copy could not be verified. The original book is preserved.",
            );
        }
        return { saved, control: await this.context.control() };
      },
    );
    await this.options.fault?.("after-safety");
    const id = crypto.randomUUID();
    await this.db.transaction("rw", this.db.tables, async () => {
      await this.checkBaseline(baseline.saved, baseline.control);
      // A competing restore may have staged different history after our safety
      // transaction. Recheck admission atomically with this stage insertion.
      await this.admitHistory(snapshot, baseline.saved ? 1 : 0);
      // Pictures are immutable and shared, so storing them with the stage is
      // safe: the stage itself references them until activation or review.
      await this.db.addAssets(assets);
      await this.requireStoredAssets(snapshot);
      const payload = {
        snapshot,
        baseline: baseline.saved,
        control: baseline.control,
        createdAt: new Date().toISOString(),
      };
      await this.db.stages.add({ id, payload });
      await this.associateWithEntry("stages", id);
      this.options.fault?.("after-stage");
    });
    return id;
  }
  private async checkBaseline(
    saved: unknown,
    control: unknown,
  ): Promise<unknown> {
    // Compare the same validated representation on both sides. Loading a
    // legacy book intentionally leaves its original stored bytes untouched.
    const canonical = savedWritingBookSchema.nullable();
    const raw = await this.context.load();
    const current = canonical.parse(raw);
    const baseline = canonical.parse(saved);
    if (
      JSON.stringify(current) !== JSON.stringify(baseline) ||
      JSON.stringify(await this.context.control()) !== JSON.stringify(control)
    )
      throw new Error(
        "The saved book or editing control changed. Preview the package again to preserve the latest writing before restoring.",
      );
    return raw;
  }
  async activate(id: string): Promise<void> {
    await this.context.prepare();
    const activatedEntry = await this.db.transaction(
      "rw",
      this.db.tables,
      async () => {
        const row = (await this.context.rows("stages")).find(
          (row) => row.id === id,
        );
        if (!row)
          throw new Error(
            "The staged backup is unavailable. Choose the package again.",
          );
        const stage = stageSchema.parse(row.payload);
        await this.checkBaseline(stage.baseline, stage.control);
        await this.requireStoredAssets(stage.snapshot);
        const revision = (stage.baseline?.revision ?? -1) + 1;
        const generation = stage.control.generation + 1;
        if (
          !Number.isSafeInteger(revision) ||
          !Number.isSafeInteger(generation)
        )
          throw new Error(
            "Storage revision limit reached. Download a backup before continuing.",
          );
        const retained = await this.context.rows("recovery");
        for (const record of stage.snapshot.recovery) {
          const existing = retained.find(
            (row) => recoveryRecordSchema.parse(row.payload).id === record.id,
          );
          if (
            existing &&
            JSON.stringify(recoveryRecordSchema.parse(existing.payload)) !==
              JSON.stringify(record)
          )
            throw new Error(
              "Recovery identity collision. The original book and incoming package are preserved.",
            );
          // Equal existing records may retain an older exact schema.
          if (!existing) {
            const recordId = (await this.db.recovery.get(record.id))
              ? crypto.randomUUID()
              : record.id;
            await this.db.recovery.add({ id: recordId, payload: record });
            await this.associateWithEntry("recovery", recordId);
          }
        }
        this.options.fault?.("before-switch");
        await this.db.books.add({
          id,
          payload: { ...stage.snapshot.active, revision },
        });
        await this.db.heads.put({
          id: await this.context.storageKey(),
          datasetId: id,
        });
        // Remembered reading follows the book it describes. Without any, the
        // destination keeps what it already remembers for that book.
        if (stage.snapshot.reading)
          await this.db.reading.put({
            id: await this.presentationKey(stage.snapshot.active.book.id),
            payload: stage.snapshot.reading,
          });
        if (stage.snapshot.print)
          await this.db.print.put({
            id: await this.presentationKey(stage.snapshot.active.book.id),
            payload: stage.snapshot.print,
          });
        // Revoke every old writer, including this page; claiming is explicit on reopen.
        await this.db.control.put({
          id: await this.context.storageKey(),
          payload: { owner: null, generation },
        });
        await this.db.stages.delete(id);
        await dissociate(this.db.libraryTables, "stages", [id]);
        // The slot's entry now holds the activated book. Records of any other
        // portable book become explicit legacy records rather than its history.
        const entry =
          (await this.context.entry()) ??
          (await registerSlot(this.db.libraryTables, {
            origin: "restored",
            now: new Date().toISOString(),
            newId: () => crypto.randomUUID(),
          }));
        if (!entry)
          throw new Error(
            "The restored book could not be registered. Nothing was changed.",
          );
        const currentEntry = {
          ...entry,
          bookId: stage.snapshot.active.book.id,
        };
        await associate(this.db.libraryTables, "books", id, {
          kind: "entry",
          entryId: entry.id,
        });
        for (const store of ["books", "recovery"] as const) {
          for (const row of await this.context.rows(store)) {
            await associate(
              this.db.libraryTables,
              store,
              row.id,
              ownerOf(store, row.payload, currentEntry),
            );
          }
        }
        await writeCatalogSummary(
          this.db,
          currentEntry,
          { ...stage.snapshot.active, revision },
          // A schema-only upgrade leaves the canonical writing unchanged.
          stage.baseline && sameSavedBook(stage.baseline, stage.snapshot.active)
            ? undefined
            : new Date().toISOString(),
        );
        this.options.fault?.("after-switch");
        return currentEntry;
      },
    );
    this.context.bind(activatedEntry);
    publishWritingChange(this.db.name, this.context.entryId);
  }
  private async associateWithEntry(
    store: "recovery" | "stages",
    id: string,
  ): Promise<void> {
    const tables = this.db.libraryTables;
    const entry = await this.context.entry();
    await associate(
      tables,
      store,
      id,
      entry
        ? { kind: "entry", entryId: entry.id }
        : { kind: "legacy", reason: "no-current-book" },
    );
  }
  async candidates(): Promise<RestoreCandidate[]> {
    await this.context.prepare();
    return this.db.transaction("r", this.db.tables, async () =>
      (await this.context.rows("stages")).map((row) => ({
        id: row.id,
        snapshot: stageSchema.parse(row.payload).snapshot,
      })),
    );
  }
  close(): void {
    this.db.close();
  }
  private async presentationKey(bookId: string): Promise<string> {
    const entry = await this.context.entry();
    return entry && entry.storageKey !== "active" ? entry.id : bookId;
  }
}
