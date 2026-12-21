import { manuscriptWords, type SavedWritingBook } from "../../features/book";
import {
  catalogSummarySchema,
  type LibraryEntry,
} from "../../features/library";
import type { WritingDatabase } from "./writing-database";

/** Called inside the same transaction as the canonical save/head switch. */
export async function writeCatalogSummary(
  db: WritingDatabase,
  entry: LibraryEntry,
  saved: SavedWritingBook,
  editedAt: string | undefined,
) {
  const row = await db.library.get(entry.id);
  if (!row)
    throw new Error(
      "The selected library entry is missing. Nothing was saved.",
    );
  const prior = catalogSummarySchema.safeParse(row.summary);
  const previousEdit =
    prior.success &&
    prior.data.bookId === saved.book.id &&
    prior.data.revision === saved.revision - 1
      ? prior.data.editedAt
      : null;
  await db.library.put({
    ...row,
    payload: { ...entry, bookId: saved.book.id },
    summary: catalogSummarySchema.parse({
      revision: saved.revision,
      bookId: saved.book.id,
      title: saved.book.title,
      ...(saved.book.cover && "assetId" in saved.book.cover
        ? { coverAssetId: saved.book.cover.assetId }
        : {}),
      author: saved.book.author,
      words: manuscriptWords(saved.book),
      target: saved.book.goal?.target ?? null,
      editedAt: editedAt ?? previousEdit,
    }),
  });
}
