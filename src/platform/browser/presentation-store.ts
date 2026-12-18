import type { LibraryEntry } from "../../features/library";
import { BookContext } from "./book-context";
import { WritingDatabase } from "./writing-database";

type Settings = "reading" | "print";

/** Tuple keys cannot collide with any legacy string ID. The second part
 * keeps earlier books' settings separate during compatibility replacement. */
export function presentationKey(
  entry: LibraryEntry,
  bookId: string,
): [string, string] {
  return [entry.id, bookId];
}

export async function readPresentation(
  db: WritingDatabase,
  store: Settings,
  entry: LibraryEntry,
  bookId: string,
): Promise<unknown> {
  const current = await db[store].get(presentationKey(entry, bookId));
  if (current) return current.payload;
  // Only the original slot ever owned portable-ID preferences.
  if (entry.storageKey === "active")
    return (await db[store].get(bookId))?.payload;
  return undefined;
}

export class PresentationStore {
  private readonly db: WritingDatabase;
  private readonly context: BookContext;
  constructor(
    private readonly store: Settings,
    name: string,
    entryId?: string,
  ) {
    this.db = new WritingDatabase(name);
    this.context = new BookContext(this.db, entryId);
  }
  private async selected(bookId: string) {
    const entry = await this.context.entry();
    if (!entry || entry.bookId !== bookId)
      throw new Error(
        "The selected book changed. Reopen it before changing settings. Stored data is preserved.",
      );
    this.context.bind(entry);
    return entry;
  }
  load(bookId: string) {
    return this.db.transaction(
      "r",
      this.db.library,
      this.db[this.store],
      async () =>
        readPresentation(
          this.db,
          this.store,
          await this.selected(bookId),
          bookId,
        ),
    );
  }
  async save(bookId: string, payload: unknown) {
    await this.db.transaction(
      "rw",
      this.db.library,
      this.db[this.store],
      async () => {
        const id = presentationKey(await this.selected(bookId), bookId);
        await this.db[this.store].put({ id, payload });
      },
    );
  }
  close() {
    this.db.close();
  }
}
