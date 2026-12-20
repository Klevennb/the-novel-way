import Dexie, { type EntityTable } from "dexie";
import { z } from "zod";
import { STORAGE_VERSIONS } from "../../shared/primitives/storage-versions";
import type { EditingControl } from "../../features/book";
import {
  pictureAssetSchema,
  assetMetadataSchema,
  type PictureAsset,
} from "../../features/media";
import { registerSlot, type LibraryTables } from "./library-records";

export const WRITING_DATABASE_VERSION = STORAGE_VERSIONS.database;
export const WRITING_DATABASE_NAME = "the-novel-way-writing";
export const controlSchema: z.ZodType<EditingControl> = z.strictObject({
  owner: z.string().min(1).nullable(),
  generation: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
});
export const expectationSchema = z.strictObject({
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  control: controlSchema,
});
export interface StoredAssetRow {
  id: string;
  metadata: unknown;
  original: ArrayBuffer;
  display: ArrayBuffer;
}
export interface WritingDatabaseOptions {
  /** Test hook inside the library migration; a throw aborts the upgrade. */
  migrationFault?(): void;
}
/** An exact standalone copy, independent of any larger shared buffer. */
const copy = (bytes: Uint8Array): ArrayBuffer => bytes.slice().buffer;
export class WritingDatabase extends Dexie {
  declare books: EntityTable<{ id: string; payload: unknown }, "id">;
  declare control: EntityTable<{ id: string; payload: EditingControl }, "id">;
  declare heads: EntityTable<{ id: string; datasetId: string }, "id">;
  declare recovery: EntityTable<{ id: string; payload: unknown }, "id">;
  declare stages: EntityTable<{ id: string; payload: unknown }, "id">;
  /** Immutable picture bytes by asset ID, shared by every dataset. */
  declare assets: EntityTable<StoredAssetRow, "id">;
  /** Unvalidated reading state by entry/book tuple or legacy book ID; see the reader feature. */
  declare reading: EntityTable<
    { id: string | [string, string]; payload: unknown },
    "id"
  >;
  /** Unvalidated print layout by entry/book tuple or legacy book ID; see the print feature. */
  declare print: EntityTable<
    { id: string | [string, string]; payload: unknown },
    "id"
  >;
  /** Unvalidated local library entries by entry ID; see the library feature. */
  declare library: EntityTable<
    {
      id: string;
      payload: unknown;
      summary?: unknown;
      lastOpenedAt?: unknown;
      lastEditedChapterId?: unknown;
    },
    "id"
  >;
  /** Unvalidated entry or legacy ownership of retained records. */
  declare associations: EntityTable<{ id: string; payload: unknown }, "id">;
  constructor(name: string, options: WritingDatabaseOptions = {}) {
    super(name);
    this.version(1).stores({ books: "id" });
    // Additive migration: existing book bytes are not rewritten.
    this.version(2).stores({
      books: "id",
      control: "id",
    });
    this.version(3)
      .stores({
        books: "id",
        control: "id",
        heads: "id",
        recovery: "id",
        stages: "id",
      })
      .upgrade(async (transaction) => {
        // Preserve the original row byte-for-byte; only add a pointer.
        if (await transaction.table("books").get("active"))
          await transaction
            .table("heads")
            .put({ id: "active", datasetId: "active" });
      });
    // Additive: pictures are stored apart from book snapshots so every
    // dataset, retained copy and stage can share one immutable asset.
    this.version(4).stores({
      books: "id",
      control: "id",
      heads: "id",
      recovery: "id",
      stages: "id",
      assets: "id",
    });
    // Additive: scrolling-reader settings and place, keyed by book ID and
    // outside every book snapshot, so reading never changes a revision.
    this.version(5).stores({
      books: "id",
      control: "id",
      heads: "id",
      recovery: "id",
      stages: "id",
      assets: "id",
      reading: "id",
    });
    // Additive: the print layout, keyed by book ID and outside every book
    // snapshot, so any tab can change it without editing control.
    this.version(6).stores({
      books: "id",
      control: "id",
      heads: "id",
      recovery: "id",
      stages: "id",
      assets: "id",
      reading: "id",
      print: "id",
    });
    // Additive: the local library catalog and record associations. The
    // current book is registered once, keeping its head and control rows,
    // and no book, history or stage record is rewritten. The upgrade runs
    // in the version-change transaction, so an interruption retries whole.
    this.version(WRITING_DATABASE_VERSION)
      .stores({
        books: "id",
        control: "id",
        heads: "id",
        recovery: "id",
        stages: "id",
        assets: "id",
        reading: "id",
        print: "id",
        library: "id",
        associations: "id",
      })
      .upgrade(async (transaction) => {
        const table = (name: keyof LibraryTables) => transaction.table(name);
        await registerSlot(
          {
            heads: table("heads"),
            books: table("books"),
            recovery: table("recovery"),
            stages: table("stages"),
            library: table("library"),
            associations: table("associations"),
          },
          {
            origin: "migrated",
            now: new Date().toISOString(),
            newId: () => crypto.randomUUID(),
          },
        );
        options.migrationFault?.();
      });
    // Dexie can reopen a newer native version without requesting a version.
    // Refuse it before any application transaction edits or cleans records.
    this.on(
      "ready",
      () => {
        if (this.backendDB().version > WRITING_DATABASE_VERSION * 10)
          throw new Error(
            "This database was created by a newer app. Use a compatible version or download a read-only storage diagnostic. Stored data is preserved.",
          );
      },
      true,
    );
  }
  get libraryTables(): LibraryTables {
    return this;
  }
  /** IDs from `ids` with no stored asset, read without loading bytes. */
  async missingAssets(ids: Iterable<string>): Promise<string[]> {
    const wanted = [...new Set(ids)];
    if (!wanted.length) return [];
    const found = new Set(
      await this.assets.where("id").anyOf(wanted).primaryKeys(),
    );
    return wanted.filter((id) => !found.has(id));
  }
  async readAsset(id: string): Promise<PictureAsset | undefined> {
    const row = await this.assets.get(id);
    if (!row) return undefined;
    const asset = pictureAssetSchema.parse({
      metadata: row.metadata,
      original: new Uint8Array(row.original),
      display: new Uint8Array(row.display),
    });
    if (asset.metadata.id !== id)
      throw new Error("A stored picture does not match its identity.");
    return asset;
  }
  /**
   * Add verified assets. Assets are immutable: an existing ID must hold the
   * same bytes, and nothing here ever replaces or deletes stored pictures.
   */
  async addAssets(assets: readonly PictureAsset[]): Promise<void> {
    for (const asset of assets) {
      const existing = await this.assets.get(asset.metadata.id);
      if (existing) {
        const stored = assetMetadataSchema.parse(existing.metadata);
        if (
          stored.sha256 !== asset.metadata.sha256 ||
          stored.display.sha256 !== asset.metadata.display.sha256 ||
          !sameBytes(existing.original, asset.original) ||
          !sameBytes(existing.display, asset.display)
        )
          throw new Error(
            "A different picture already uses this identity. The current book and incoming pictures are preserved.",
          );
        continue;
      }
      await this.assets.add({
        id: asset.metadata.id,
        metadata: asset.metadata,
        original: copy(asset.original),
        display: copy(asset.display),
      });
    }
  }
  async activeId(): Promise<string | null> {
    const head = await this.heads.get("active");
    return head
      ? z
          .strictObject({
            id: z.literal("active"),
            datasetId: z.string().min(1),
          })
          .parse(head).datasetId
      : null;
  }
  async readActive(): Promise<unknown> {
    const id = await this.activeId();
    if (id === null) return null;
    const row = await this.books.get(id);
    if (!row)
      throw new Error(
        "The active book is missing. Stored records have been preserved.",
      );
    return row.payload;
  }
  async writeActive(payload: unknown): Promise<void> {
    const id = await this.activeId();
    if (id === null) throw new Error("No active book is available.");
    await this.books.put({ id, payload });
  }
  async readControl(storageKey = "active"): Promise<EditingControl> {
    const row = await this.control.get(storageKey);
    return row
      ? controlSchema.parse(row.payload)
      : { owner: null, generation: 0 };
  }
}
function sameBytes(stored: ArrayBuffer, incoming: Uint8Array) {
  const bytes = new Uint8Array(stored);
  return (
    bytes.length === incoming.length &&
    bytes.every((value, index) => value === incoming[index])
  );
}
