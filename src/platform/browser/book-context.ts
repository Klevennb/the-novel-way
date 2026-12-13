import {
  libraryEntrySchema,
  readListing,
  slotEntry,
  recordAssociationSchema,
  associationKey,
  type AssociatedStore,
  type LibraryEntry,
} from "../../features/library";
import type { WritingDatabase } from "./writing-database";
import { ensureSlot } from "./library-records";

/** A repository's selection is fixed; catalog recency never retargets it. */
export class BookContext {
  private selected?: string;
  private key?: string;
  constructor(
    private readonly db: WritingDatabase,
    entryId?: string,
  ) {
    this.selected = entryId;
  }
  get entryId(): string | undefined {
    return this.selected;
  }
  get usesLegacySlot(): boolean {
    return this.key === "active";
  }
  bind(entry: LibraryEntry): void {
    if (this.selected && this.selected !== entry.id)
      throw new Error("An open repository cannot change books.");
    this.selected = entry.id;
    this.key = entry.storageKey;
  }
  /** Compatibility for a legacy head installed without catalog metadata. */
  async prepare(): Promise<void> {
    if (this.selected) return;
    const entry = await this.db.transaction("rw", this.db.tables, async () => {
      await ensureSlot(this.db.libraryTables, {
        origin: "migrated",
        now: new Date().toISOString(),
        newId: () => crypto.randomUUID(),
      });
      return this.entry();
    });
    if (entry) this.bind(entry);
  }
  async entry(): Promise<LibraryEntry | null> {
    const row = this.selected ? await this.db.library.get(this.selected) : null;
    const entry = this.selected
      ? libraryEntrySchema.parse(row?.payload)
      : slotEntry(readListing(await this.db.library.toArray()));
    if (entry) {
      if (row && row.id !== entry.id)
        throw new Error(
          "The library entry identity is inconsistent. Stored data is preserved.",
        );
      if (this.key && this.key !== entry.storageKey)
        throw new Error(
          "The selected book changed its storage identity. Reopen it; your draft is preserved.",
        );
      if (this.selected) this.key = entry.storageKey;
    }
    return entry;
  }
  async storageKey(): Promise<string> {
    return (await this.entry())?.storageKey ?? "active";
  }
  async load(): Promise<unknown> {
    const head = await this.db.heads.get(await this.storageKey());
    if (!head) {
      if (await this.entry())
        throw new Error(
          "The selected book is missing. Stored data is preserved.",
        );
      return null;
    }
    const row = await this.db.books.get(head.datasetId);
    if (!row)
      throw new Error(
        "The selected book is missing. Stored data is preserved.",
      );
    return row.payload;
  }
  async control() {
    return this.db.readControl(await this.storageKey());
  }
  async rows(store: AssociatedStore, legacy = false) {
    const entry = await this.entry();
    const rows: { id: string; payload: unknown }[] = [];
    for (const row of await this.db[store].toArray()) {
      const association = await this.db.associations.get(
        associationKey(store, row.id),
      );
      const parsed = recordAssociationSchema.parse(association?.payload);
      if (parsed.store !== store || parsed.recordId !== row.id)
        throw new Error(
          "A recovery association is inconsistent. Stored records are preserved.",
        );
      const belongs =
        parsed.owner.kind === "entry" && parsed.owner.entryId === entry?.id;
      const emptyStage =
        !entry &&
        store === "stages" &&
        parsed.owner.kind === "legacy" &&
        parsed.owner.reason === "no-current-book";
      if (legacy ? parsed.owner.kind === "legacy" : belongs || emptyStage)
        rows.push(row);
    }
    return rows;
  }
}
