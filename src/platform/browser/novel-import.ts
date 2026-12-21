import {
  LIBRARY_ENTRY_VERSION,
  catalogSummarySchema,
  importedTitle,
  matchingNovels,
  readListing,
  type ImportPorts,
  type LibraryEntry,
} from "../../features/library";
import {
  backupSnapshotSchema,
  requireCompleteAssets,
  type BackupSnapshot,
} from "../../features/recovery";
import { verifyPictureAsset } from "../../features/media";
import { BrowserBookLibrary } from "./book-library";
import { writeCatalogSummary } from "./catalog-summary";
import { associate } from "./library-records";
import { presentationKey } from "./presentation-store";
import { WritingDatabase, WRITING_DATABASE_NAME } from "./writing-database";
import { publishWritingChange } from "./writing-signals";

export class BrowserNovelImport implements ImportPorts {
  constructor(
    private readonly name = WRITING_DATABASE_NAME,
    private readonly beforeCommit?: () => void,
  ) {}
  async matches(bookId: string) {
    const library = new BrowserBookLibrary(this.name);
    try {
      const { shelf, trash } = await library.catalog();
      const ids = new Set(
        (await library.entries()).entries
          .filter((entry) => entry.bookId === bookId)
          .map((entry) => entry.id),
      );
      return matchingNovels(shelf, bookId, ids, trash);
    } finally {
      library.close();
    }
  }

  async add(raw: BackupSnapshot, copy: boolean) {
    const snapshot = backupSnapshotSchema.parse(raw);
    requireCompleteAssets(snapshot);
    for (const asset of snapshot.assets ?? []) await verifyPictureAsset(asset);
    const db = new WritingDatabase(this.name);
    const id = crypto.randomUUID();
    try {
      await db.transaction("rw", db.tables, async () => {
        const rows = await db.library.toArray();
        const { book } = snapshot.active;
        const duplicate = readListing(rows).entries.some(
          (entry) => entry.bookId === book.id,
        );
        if (duplicate !== copy)
          throw new Error("Library changed. Preview the file again.");
        if (copy) {
          const titles = new Set(
            rows.map(
              (row) =>
                catalogSummarySchema.safeParse(row.summary).data?.title ?? "",
            ),
          );
          book.title = importedTitle(book.title, titles);
        }
        await stageEntry(db, id, snapshot);
        this.beforeCommit?.();
      });
      publishWritingChange(this.name, id);
    } finally {
      db.close();
    }
  }
}

// No committed intermediate rows. A crash rolls back the entire addition.
async function stageEntry(
  db: WritingDatabase,
  id: string,
  snapshot: BackupSnapshot,
) {
  const saved = { ...snapshot.active, revision: 0 };
  const bookId = saved.book.id;
  const entry: LibraryEntry = {
    version: LIBRARY_ENTRY_VERSION,
    id,
    storageKey: id,
    bookId,
    origin: "restored",
    registeredAt: new Date().toISOString(),
    trashedAt: null,
  };
  const owner = { kind: "entry", entryId: id } as const;
  await db.addAssets(snapshot.assets ?? []);
  await db.books.add({ id, payload: saved });
  await associate(db.libraryTables, "books", id, owner);
  for (const record of snapshot.recovery) {
    const key = crypto.randomUUID();
    await db.recovery.add({ id: key, payload: record });
    await associate(db.libraryTables, "recovery", key, owner);
  }
  const key = presentationKey(entry, bookId);
  if (snapshot.reading)
    await db.reading.add({ id: key, payload: snapshot.reading });
  if (snapshot.print) await db.print.add({ id: key, payload: snapshot.print });
  await db.control.add({ id, payload: { owner: null, generation: 1 } });
  await db.heads.add({ id, datasetId: id });
  await db.library.add({ id, payload: entry });
  await writeCatalogSummary(db, entry, saved, undefined);
}
