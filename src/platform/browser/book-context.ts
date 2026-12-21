import {
  libraryEntrySchema,
  readListing,
  slotEntry,
  recordAssociationSchema,
  associationKey,
  portableBookId,
  trashedAt,
  type AssociatedStore,
  type LibraryEntry,
} from "../../features/library";
import { BookInTrashError, BookMissingError } from "../../features/book";
import type { WritingDatabase } from "./writing-database";
import { ensureSlot } from "./library-records";

/** Only this page's successful first creation or activation may select a book. */
export class FirstBook {
  entry?: LibraryEntry;
}
export type BookSelection = string | FirstBook;

/**
 * Whether a context may resolve a trashed entry. Only Trash commands and
 * catalog maintenance include them; every authoring, reading and recovery
 * command is refused, so nothing can modify a trashed book.
 */
export type TrashedEntries = "refuse" | "include";

/** A repository's selection is fixed; catalog recency never retargets it. */
export class BookContext {
  private selected?: string;
  private key?: string;
  constructor(
    private readonly db: WritingDatabase,
    private readonly selection?: BookSelection,
    private readonly trashed: TrashedEntries = "refuse",
  ) {
    if (typeof selection === "string") this.selected = selection;
  }
  get entryId(): string | undefined {
    return (
      this.selected ??
      (this.selection instanceof FirstBook
        ? this.selection.entry?.id
        : undefined)
    );
  }
  get usesLegacySlot(): boolean {
    return this.key === "active";
  }
  bind(entry: LibraryEntry): void {
    if (this.entryId !== undefined && this.entryId !== entry.id)
      throw new Error("An open repository cannot change books.");
    if (this.selection instanceof FirstBook) this.selection.entry = entry;
    this.selected = entry.id;
    this.key = entry.storageKey;
  }
  /** Compatibility for a legacy head installed without catalog metadata. */
  async prepare(): Promise<void> {
    if (this.selection !== undefined || this.selected !== undefined) return;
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
    if (this.selection instanceof FirstBook) {
      if (this.selection.entry) this.bind(this.selection.entry);
      else {
        if (await this.db.library.count())
          throw new Error("A book already exists. Open it from the bookshelf.");
        return null;
      }
    }
    const row =
      this.selected !== undefined
        ? await this.db.library.get(this.selected)
        : null;
    if (this.selected !== undefined && !row) throw new BookMissingError();
    const entry =
      this.selected !== undefined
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
      if (this.selected !== undefined) this.key = entry.storageKey;
      const matching = readListing(
        await this.db.library.toArray(),
      ).entries.filter(
        (candidate) => candidate.storageKey === entry.storageKey,
      );
      if (
        matching.length !== 1 ||
        (entry.storageKey !== "active" && entry.storageKey !== entry.id)
      )
        throw new Error(
          "The library contains conflicting book storage identities. Stored data is preserved; download a diagnostic.",
        );
      if (this.trashed === "refuse" && trashedAt(entry) !== null)
        throw new BookInTrashError();
    }
    return entry;
  }
  async storageKey(): Promise<string> {
    return (await this.entry())?.storageKey ?? "active";
  }
  async load(): Promise<unknown> {
    const entry = await this.entry();
    const head = await this.db.heads.get(entry?.storageKey ?? "active");
    if (!head) {
      if (await this.entry())
        throw new Error(
          "The selected book is missing. Stored data is preserved.",
        );
      return null;
    }
    if (!entry || typeof head.datasetId !== "string" || !head.datasetId)
      throw new Error(
        "The selected book's storage pointer is inconsistent. Stored data is preserved.",
      );
    const row = await this.db.books.get(head.datasetId);
    if (!row)
      throw new Error(
        "The selected book is missing. Stored data is preserved.",
      );
    const association = recordAssociationSchema.parse(
      (await this.db.associations.get(associationKey("books", row.id)))
        ?.payload,
    );
    const owner = association.owner;
    const ownDataset = owner.kind === "entry" && owner.entryId === entry.id;
    const unreadableLegacy =
      entry.bookId === null &&
      portableBookId(row.payload) === null &&
      owner.kind === "legacy" &&
      owner.reason === "unreadable";
    if (
      association.store !== "books" ||
      association.recordId !== row.id ||
      (!ownDataset && !unreadableLegacy) ||
      portableBookId(row.payload) !== entry.bookId
    )
      throw new Error(
        "The selected book's dataset belongs to a different or inconsistent library entry. Stored data is preserved; download a diagnostic.",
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
