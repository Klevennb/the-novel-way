import { PresentationStore } from "./presentation-store";
import {
  readingStateSchema,
  type ReadingState,
  type ReadingStore,
} from "../../features/reader";
import { WRITING_DATABASE_NAME } from "./writing-database";

/**
 * Reading state beside the book database. Each write replaces one small row
 * for one book in its own transaction; the book snapshot, its revision and
 * editing control are never touched, so any tab may read and remember.
 * Concurrent reader tabs follow last-write-wins.
 */
export class BrowserReadingStore implements ReadingStore {
  private readonly settings: PresentationStore;
  constructor(name = WRITING_DATABASE_NAME, entryId?: string) {
    this.settings = new PresentationStore("reading", name, entryId);
  }
  async load(bookId: string): Promise<unknown> {
    return this.settings.load(bookId);
  }
  async save(bookId: string, state: ReadingState): Promise<void> {
    const payload = readingStateSchema.parse(state);
    await this.settings.save(bookId, payload);
  }
  close(): void {
    this.settings.close();
  }
}
