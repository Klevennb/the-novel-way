import {
  readListing,
  type BookLibrary,
  type LibraryListing,
  type LibraryLookup,
  catalogSummarySchema,
  type CatalogSummary,
} from "../../features/library";
import {
  WritingDatabase,
  WRITING_DATABASE_NAME,
  type WritingDatabaseOptions,
} from "./writing-database";

/**
 * Read-only access to the local library catalog. Opening it runs the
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
  close(): void {
    this.db.close();
  }
}
