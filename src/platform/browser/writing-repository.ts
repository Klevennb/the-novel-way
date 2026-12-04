import Dexie, { type EntityTable } from "dexie";
import {
  savedWritingBookSchema,
  type SavedWritingBook,
  type WritingBook,
  type WritingRepository,
} from "../../features/book";

export const WRITING_DATABASE_VERSION = 1;
export const WRITING_DATABASE_NAME = "the-novel-way-writing";
class WritingDatabase extends Dexie {
  declare books: EntityTable<{ id: string; payload: unknown }, "id">;
  constructor(name: string) {
    super(name);
    this.version(WRITING_DATABASE_VERSION).stores({ books: "id" });
  }
}

// A single snapshot row makes content, activity, metadata and revision atomic.
// This database is separate from disposable phase-0 experiment databases.
export class BrowserWritingRepository implements WritingRepository {
  private readonly db: WritingDatabase;
  constructor(
    name = WRITING_DATABASE_NAME,
    private readonly afterWrite?: () => void,
  ) {
    this.db = new WritingDatabase(name);
  }
  async load(): Promise<unknown> {
    const record = await this.db.books.get("active");
    return record ? record.payload : null;
  }
  async create(book: WritingBook): Promise<SavedWritingBook> {
    const saved = this.validate({ revision: 0, book });
    if (
      saved.book.activity.length ||
      saved.book.chapter.document.blocks.some(
        (block) => block.kind !== "paragraph" || block.runs.length,
      )
    )
      throw new Error("A new book must start with an empty chapter.");
    return this.db.transaction("rw", this.db.books, async () => {
      if (await this.db.books.get("active"))
        throw new Error(
          "A book already exists. Reopen it to continue writing.",
        );
      await this.db.books.add({ id: "active", payload: saved });
      this.afterWrite?.();
      return saved;
    });
  }
  async save(
    expectedRevision: number,
    book: WritingBook,
  ): Promise<SavedWritingBook> {
    const incoming = this.validate({ revision: expectedRevision + 1, book });
    const candidate = incoming.book;
    return this.db.transaction("rw", this.db.books, async () => {
      const current = this.validate(await this.load());
      if (JSON.stringify(current.book) === JSON.stringify(candidate))
        return current;
      if (current.revision !== expectedRevision)
        throw new Error(
          "The saved book changed in another session. Download your recovery copy before reopening.",
        );
      if (
        candidate.id !== current.book.id ||
        candidate.chapter.id !== current.book.chapter.id ||
        candidate.reportingTimeZone !== current.book.reportingTimeZone ||
        candidate.createdAt !== current.book.createdAt
      )
        throw new Error(
          "Book identity and reporting timezone cannot change during writing.",
        );
      if (
        candidate.activity.length !== current.book.activity.length + 1 ||
        JSON.stringify(candidate.activity.slice(0, -1)) !==
          JSON.stringify(current.book.activity)
      )
        throw new Error(
          "Writing activity must preserve the committed history.",
        );
      await this.db.books.put({ id: "active", payload: incoming });
      this.afterWrite?.();
      return incoming;
    });
  }
  private validate(raw: unknown): SavedWritingBook {
    const parsed = savedWritingBookSchema.safeParse(raw);
    if (!parsed.success)
      throw new Error(
        "Stored or incoming content is unsupported. Download a recovery copy; the stored book has been preserved.",
      );
    return parsed.data;
  }
  close(): void {
    this.db.close();
  }
  async destroy(): Promise<void> {
    await this.db.delete();
  }
}
