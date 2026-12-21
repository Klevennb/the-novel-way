import {
  LEGACY_SLOT_KEY,
  checkRemoval,
  moveEntryToTrash,
  restoreEntryFromTrash,
  type LibraryEntry,
  type TrashChange,
  type TrashedNovel,
} from "../../features/library";
import type { EditingControl } from "../../features/book";
import { BookContext } from "./book-context";
import { removeEntryData } from "./book-removal";
import { forgetBackupRequest } from "./backup-request-log";
import { BrowserBookLibrary } from "./book-library";
import { WritingDatabase, WRITING_DATABASE_NAME } from "./writing-database";
import { publishWritingChange } from "./writing-signals";

export interface BookTrashOptions {
  /** The current time; injected so tests control removal timestamps. */
  now?: () => string;
  /** Test hook inside the committing transaction; a throw aborts it. */
  beforeCommit?: () => void;
}

type Rule = (entry: LibraryEntry, control: EditingControl) => TrashChange;

/**
 * Moves library entries to and from book Trash. Each change rereads the
 * entry and its editing control inside the transaction that commits it, and
 * touches nothing else: the manuscript, history, settings, pictures and
 * catalog summary are kept exactly as they were.
 */
export class BrowserBookTrash {
  private readonly db: WritingDatabase;
  private readonly now: () => string;
  constructor(
    private readonly name = WRITING_DATABASE_NAME,
    private readonly options: BookTrashOptions = {},
  ) {
    this.db = new WritingDatabase(name);
    this.now = options.now ?? (() => new Date().toISOString());
  }
  async list(): Promise<TrashedNovel[]> {
    const library = new BrowserBookLibrary(this.name);
    try {
      return await library.trashed();
    } finally {
      library.close();
    }
  }
  moveToTrash(entryId: string): Promise<void> {
    return this.change(entryId, (entry, control) =>
      moveEntryToTrash(entry, control, this.now()),
    );
  }
  restore(entryId: string): Promise<void> {
    return this.change(entryId, restoreEntryFromTrash);
  }
  /**
   * Permanently remove a trashed entry the author confirmed. Its Trash
   * time, retention period and editing control are rechecked against the
   * injected clock inside the committing transaction, so a concurrent
   * restore, a new move to Trash or an early request removes nothing.
   */
  async remove(entryId: string, confirmedTrashedAt: string): Promise<void> {
    const db = this.db;
    const removed = await db.transaction("rw", db.tables, async () => {
      if (!(await db.library.get(entryId)))
        throw new Error(
          "This novel is no longer in your library. Nothing was changed.",
        );
      const context = new BookContext(db, entryId, "include");
      const entry = await context.entry();
      if (!entry) throw new Error("Missing library entry");
      checkRemoval(
        entry,
        await context.control(),
        confirmedTrashedAt,
        this.now(),
      );
      await removeEntryData(db, context, entry);
      this.options.beforeCommit?.();
      return entry;
    });
    // Reminder metadata lives outside the database; forget it after commit.
    forgetBackupRequest(removed.id, removed.storageKey === LEGACY_SLOT_KEY);
    publishWritingChange(db.name, entryId);
  }
  private async change(entryId: string, rule: Rule): Promise<void> {
    const db = this.db;
    await db.transaction("rw", db.tables, async () => {
      if (!(await db.library.get(entryId)))
        throw new Error(
          "This novel is no longer in your library. Nothing was changed.",
        );
      // The context validates the entry's storage identity before any write.
      const context = new BookContext(db, entryId, "include");
      const entry = await context.entry();
      if (!entry) throw new Error("Missing library entry");
      const next = rule(entry, await context.control());
      await db.library.update(entry.id, { payload: next.entry });
      await db.control.put({ id: entry.storageKey, payload: next.control });
      this.options.beforeCommit?.();
    });
    publishWritingChange(db.name, entryId);
  }
  close(): void {
    this.db.close();
  }
}
