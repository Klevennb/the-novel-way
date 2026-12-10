import {
  readingStateSchema,
  type ReadingState,
  type ReadingStore,
} from "../../features/reader";
import { WritingDatabase, WRITING_DATABASE_NAME } from "./writing-database";

/**
 * Reading state beside the book database. Each write replaces one small row
 * for one book in its own transaction; the book snapshot, its revision and
 * editing control are never touched, so any tab may read and remember.
 * Concurrent reader tabs follow last-write-wins.
 */
export class BrowserReadingStore implements ReadingStore {
  private readonly db: WritingDatabase;
  constructor(name = WRITING_DATABASE_NAME) {
    this.db = new WritingDatabase(name);
  }
  async load(bookId: string): Promise<unknown> {
    return (await this.db.reading.get(bookId))?.payload;
  }
  async save(bookId: string, state: ReadingState): Promise<void> {
    const payload = readingStateSchema.parse(state);
    await this.db.reading.put({ id: bookId, payload });
  }
  close(): void {
    this.db.close();
  }
}
