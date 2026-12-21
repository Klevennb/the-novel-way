import {
  ASSOCIATED_STORES,
  LEGACY_SLOT_KEY,
  associationKey,
  type AssociatedStore,
  type LibraryEntry,
} from "../../features/library";
import type { BookContext } from "./book-context";
import type { WritingDatabase } from "./writing-database";

/**
 * Delete everything exclusively owned by one library entry, inside the
 * caller's transaction: its catalog row, head and editing-control rows, the
 * datasets, restore points and stages associated with it, and its reading
 * and print settings.
 *
 * Records associated with another entry or with legacy recovery are kept,
 * even when they carry the same portable book. Picture and cover files are
 * never deleted here: the explicit storage cleanup reclaims them later only
 * once nothing else refers to them and their grace period is over.
 */
export async function removeEntryData(
  db: WritingDatabase,
  context: BookContext,
  entry: LibraryEntry,
): Promise<void> {
  // Reading every association first refuses removal when any is unreadable,
  // because ownership could not then be proven.
  const owned: { store: AssociatedStore; ids: string[] }[] = [];
  for (const store of ASSOCIATED_STORES)
    owned.push({ store, ids: await ownedIds(context, store) });
  await refuseSharedDatasets(
    db,
    entry,
    owned.find(({ store }) => store === "books")?.ids ?? [],
  );
  for (const { store, ids } of owned) {
    await db[store].bulkDelete(ids);
    await db.associations.bulkDelete(
      ids.map((id) => associationKey(store, id)),
    );
  }
  for (const store of ["reading", "print"] as const)
    await db[store].bulkDelete(await presentationKeys(db, store, entry));
  await db.heads.delete(entry.storageKey);
  await db.control.delete(entry.storageKey);
  await db.library.delete(entry.id);
}

async function ownedIds(
  context: BookContext,
  store: AssociatedStore,
): Promise<string[]> {
  try {
    return (await context.rows(store)).map((row) => row.id);
  } catch (error) {
    throw new Error(
      "Some of this novel's stored records could not be read, so nothing was removed. Download a storage diagnostic.",
      { cause: error },
    );
  }
}

/** A dataset another entry's head points to is never deleted. */
async function refuseSharedDatasets(
  db: WritingDatabase,
  entry: LibraryEntry,
  datasetIds: readonly string[],
): Promise<void> {
  const owned = new Set(datasetIds);
  for (const head of await db.heads.toArray())
    if (head.id !== entry.storageKey && owned.has(head.datasetId))
      throw new Error(
        "Another novel uses this novel's stored data, so nothing was removed. Download a storage diagnostic.",
      );
}

/**
 * The entry's own presentation rows. Only the original slot ever owned rows
 * keyed by the bare portable book ID; other entries use entry-scoped keys.
 */
async function presentationKeys(
  db: WritingDatabase,
  store: "reading" | "print",
  entry: LibraryEntry,
): Promise<(string | [string, string])[]> {
  const keys = await db[store].toCollection().primaryKeys();
  return keys.filter((key) =>
    Array.isArray(key)
      ? key[0] === entry.id
      : entry.storageKey === LEGACY_SLOT_KEY && key === entry.bookId,
  );
}
