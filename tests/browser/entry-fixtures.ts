import {
  createWritingBook,
  savedWritingBookSchema,
} from "../../src/features/book";
import { BrowserWritingRepository } from "../../src/platform/browser/writing-repository";
import { WritingDatabase } from "../../src/platform/browser/writing-database";
import { associate } from "../../src/platform/browser/library-records";
import type { LibraryEntry } from "../../src/features/library";

/** Arrange independent local copies; multiple-book creation UI is ticket 05. */
export async function entryFixture() {
  const name = `entry-scope-${crypto.randomUUID()}`;
  const db = new WritingDatabase(name);
  const ports = {
    id: () => crypto.randomUUID(),
    now: () => "2026-12-12T12:00:00.000Z",
  };
  const source = createWritingBook("UTC", ports);
  const entries: LibraryEntry[] = ["a", "b"].map((id) => ({
    version: 1,
    id: `entry-${id}`,
    storageKey: id === "a" ? "active" : `entry-${id}`,
    bookId: source.id,
    registeredAt: ports.now(),
    origin: "created",
  }));
  await db
    .transaction("rw", db.tables, async () => {
      for (const [index, entry] of entries.entries()) {
        const book = structuredClone(source);
        book.title = index ? "Second" : "First";
        await db.library.add({ id: entry.id, payload: entry });
        await db.books.add({ id: entry.id, payload: { revision: 0, book } });
        await db.heads.add({ id: entry.storageKey, datasetId: entry.id });
        await db.control.add({
          id: entry.storageKey,
          payload: { owner: null, generation: 0 },
        });
        await associate(db.libraryTables, "books", entry.id, {
          kind: "entry",
          entryId: entry.id,
        });
      }
    })
    .catch((error: unknown) => {
      throw new Error(`Seed entries: ${String(error)}`);
    });
  const writers = entries.map(
    (entry) => new BrowserWritingRepository(name, undefined, entry.id),
  );
  for (const writer of writers) {
    const observed = await writer.inspect().catch((error: unknown) => {
      throw new Error(`Inspect entry: ${String(error)}`);
    });
    const saved = savedWritingBookSchema.parse(observed.raw);
    await writer
      .claim({ revision: saved.revision, control: observed.control })
      .catch((error: unknown) => {
        throw new Error(`Claim entry: ${String(error)}`);
      });
  }
  return { name, db, entries, writers, ports };
}
