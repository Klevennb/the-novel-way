import { z } from "zod";
import { openWritingBook } from "../../features/book";
import { BookContext } from "./book-context";
import { writeCatalogSummary } from "./catalog-summary";
import { publishWritingChange } from "./writing-signals";
import {
  readListing,
  type BookLibrary,
  type LibraryListing,
  type LibraryLookup,
  catalogSummarySchema,
  type CatalogSummary,
  type ShelfItem,
  type LibraryEntry,
  type TrashedNovel,
  associationKey,
  recordAssociationSchema,
  trashOrder,
  trashedAt,
} from "../../features/library";
import {
  WritingDatabase,
  WRITING_DATABASE_NAME,
  type WritingDatabaseOptions,
} from "./writing-database";

/**
 * Opening the catalog runs the
 * additive library migration but never claims editing control.
 */
export class BrowserBookLibrary implements BookLibrary {
  private readonly db: WritingDatabase;
  constructor(
    name = WRITING_DATABASE_NAME,
    options: WritingDatabaseOptions = {},
  ) {
    this.db = new WritingDatabase(name, options);
  }
  async entries(): Promise<LibraryListing> {
    return this.db.transaction("r", this.db.library, async () =>
      readListing(await this.db.library.toArray()),
    );
  }
  async find(entryId: string): Promise<LibraryLookup> {
    return this.db.transaction("r", this.db.library, async () => {
      const row = await this.db.library.get(entryId);
      if (!row) return { kind: "missing", entryId };
      const [entry] = readListing([row]).entries;
      return entry
        ? { kind: "available", entry }
        : { kind: "unreadable", entryId };
    });
  }
  async summary(entryId: string): Promise<CatalogSummary | null> {
    const row = await this.db.library.get(entryId);
    if (!row?.summary) return null;
    return catalogSummarySchema.parse(row.summary);
  }
  async opened(entryId: string) {
    await this.db.transaction("rw", this.db.library, async () => {
      const entry = await new BookContext(this.db, entryId).entry();
      if (!entry) throw new Error("Missing library entry");
      await this.db.library.update(entry.id, {
        lastOpenedAt: new Date().toISOString(),
      });
    });
    // Recency is shelf order, so open bookshelves should reorder promptly.
    publishWritingChange(this.db.name, entryId);
  }
  /** Novels on the bookshelf, most recently opened first. */
  async shelf(): Promise<ShelfItem[]> {
    return (await this.catalog()).shelf;
  }
  /** Novels in book Trash, most recently trashed first. */
  async trashed(): Promise<TrashedNovel[]> {
    return (await this.catalog()).trash;
  }
  /**
   * Both listings from one read. Unreadable entries stay on the bookshelf as
   * unavailable cards: their Trash state cannot be known, and their data is
   * preserved for recovery.
   */
  async catalog(): Promise<{ shelf: ShelfItem[]; trash: TrashedNovel[] }> {
    const db = this.db;
    // Some historical installations have a head but no catalog row.
    if (!(await db.library.count()) && (await db.heads.get("active")))
      await new BookContext(db).prepare();
    const items = await db.transaction(
      "r",
      [db.library, db.heads, db.associations, db.books],
      async () => {
        const rows = await db.library.toArray();
        const listing = readListing(rows);
        const byId = new Map(rows.map((row) => [row.id, row]));
        const keys = new Map<string, number>();
        for (const { storageKey } of listing.entries)
          keys.set(storageKey, (keys.get(storageKey) ?? 0) + 1);
        const result: (ShelfItem & {
          rebuild?: boolean;
          trashedAt: string | null;
        })[] = listing.unreadable.map((id) => ({
          id,
          summary: null,
          lastOpenedAt: null,
          trashedAt: null,
        }));
        for (const entry of listing.entries) {
          const row = byId.get(entry.id);
          const opened = z.iso.datetime().safeParse(row?.lastOpenedAt);
          const cached = catalogSummarySchema.safeParse(row?.summary);
          const valid =
            keys.get(entry.storageKey) === 1 && (await this.hasHead(entry));
          result.push({
            id: entry.id,
            lastOpenedAt: opened.success ? opened.data : null,
            summary:
              valid && cached.success && cached.data.bookId === entry.bookId
                ? cached.data
                : null,
            rebuild: valid && !cached.success,
            trashedAt: trashedAt(entry),
          });
        }
        return result;
      },
    );
    for (const item of items)
      if (item.rebuild) item.summary = await this.rebuild(item.id);
    const shelf: ShelfItem[] = [];
    const trash: TrashedNovel[] = [];
    for (const { id, summary, lastOpenedAt, trashedAt } of items) {
      if (trashedAt === null) shelf.push({ id, summary, lastOpenedAt });
      else trash.push({ id, summary, trashedAt });
    }
    shelf.sort(
      (a, b) =>
        (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? "") ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    return { shelf, trash: trashOrder(trash) };
  }
  private async hasHead(entry: LibraryEntry) {
    if (
      !entry.bookId ||
      (entry.storageKey !== "active" && entry.storageKey !== entry.id)
    )
      return false;
    const head = await this.db.heads.get(entry.storageKey);
    if (typeof head?.datasetId !== "string" || !head.datasetId) return false;
    if (!(await this.db.books.where("id").equals(head.datasetId).count()))
      return false;
    const association = recordAssociationSchema.safeParse(
      (await this.db.associations.get(associationKey("books", head.datasetId)))
        ?.payload,
    );
    return (
      association.success &&
      association.data.store === "books" &&
      association.data.recordId === head.datasetId &&
      association.data.owner.kind === "entry" &&
      association.data.owner.entryId === entry.id
    );
  }
  private async rebuild(id: string) {
    const db = this.db;
    try {
      return await db.transaction(
        "rw",
        [db.library, db.heads, db.books, db.associations],
        async () => {
          // A rebuilt summary is derived metadata, not an edit, so trashed
          // entries can show their title in book Trash.
          const context = new BookContext(db, id, "include");
          const entry = await context.entry();
          if (!entry) return null;
          const cached = catalogSummarySchema.safeParse(
            (await db.library.get(id))?.summary,
          );
          if (cached.success)
            return cached.data.bookId === entry.bookId ? cached.data : null;
          const opened = openWritingBook(await context.load());
          if (opened.kind !== "editable") return null;
          await writeCatalogSummary(db, entry, opened.saved, undefined);
          return this.summary(id);
        },
      );
    } catch (error) {
      console.warn(
        "Library summary unavailable",
        error instanceof Error ? error.name : "Storage error",
      );
      return null;
    }
  }
  close(): void {
    this.db.close();
  }
}
