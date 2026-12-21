import type { EntityTable } from "dexie";
import {
  ASSOCIATED_STORES,
  LEGACY_SLOT_KEY,
  LIBRARY_ENTRY_VERSION,
  RECORD_ASSOCIATION_VERSION,
  associationKey,
  classifyRecord,
  portableBookId,
  readListing,
  recordAssociationSchema,
  slotEntry,
  type AssociatedStore,
  type LibraryEntry,
  type LibraryListing,
  type RecordOwner,
} from "../../features/library";

type PayloadTable = EntityTable<{ id: string; payload: unknown }, "id">;

/**
 * The stores the library touches. Both the Dexie upgrade transaction and
 * ordinary application transactions supply them, so the migration and the
 * compatibility writers share one implementation.
 */
export interface LibraryTables {
  heads: EntityTable<{ id: string; datasetId: string }, "id">;
  books: PayloadTable;
  recovery: PayloadTable;
  stages: PayloadTable;
  library: PayloadTable;
  associations: PayloadTable;
}

/** The saved-book envelope a record of each associated store carries. */
function savedEnvelope(store: AssociatedStore, payload: unknown): unknown {
  if (store === "books") return payload;
  if (typeof payload !== "object" || payload === null) return null;
  if (store === "recovery") return (payload as { saved?: unknown }).saved;
  const snapshot = (payload as { snapshot?: unknown }).snapshot;
  if (typeof snapshot !== "object" || snapshot === null) return null;
  return (snapshot as { active?: unknown }).active;
}

export async function readLibrary(t: LibraryTables): Promise<LibraryListing> {
  return readListing(await t.library.toArray());
}

export async function associate(
  t: LibraryTables,
  store: AssociatedStore,
  recordId: string,
  owner: RecordOwner,
): Promise<void> {
  const id = associationKey(store, recordId);
  await t.associations.put({
    id,
    payload: recordAssociationSchema.parse({
      version: RECORD_ASSOCIATION_VERSION,
      store,
      recordId,
      owner,
    }),
  });
}

export async function dissociate(
  t: LibraryTables,
  store: AssociatedStore,
  recordIds: readonly string[],
): Promise<void> {
  await t.associations.bulkDelete(
    recordIds.map((id) => associationKey(store, id)),
  );
}

/** Classify one record relative to the legacy-slot entry. */
export function ownerOf(
  store: AssociatedStore,
  payload: unknown,
  entry: LibraryEntry | null,
): RecordOwner {
  return classifyRecord(savedEnvelope(store, payload), entry);
}

/**
 * Re-associate every record not owned by another entry with the slot entry
 * or an explicit legacy reason. Unreadable associations are left untouched:
 * nothing is overwritten that cannot first be read.
 */
async function reconcileSlot(
  t: LibraryTables,
  entry: LibraryEntry | null,
): Promise<void> {
  for (const store of ASSOCIATED_STORES) {
    for (const row of await t[store].toArray()) {
      const key = associationKey(store, row.id);
      const stored = await t.associations.get(key);
      const prior = stored
        ? recordAssociationSchema.safeParse(stored.payload)
        : undefined;
      if (prior && !prior.success) continue;
      const owner = prior?.data.owner;
      if (owner?.kind === "entry" && owner.entryId !== entry?.id) continue;
      const next = ownerOf(store, row.payload, entry);
      if (JSON.stringify(owner) !== JSON.stringify(next))
        await associate(t, store, row.id, next);
    }
  }
}

export interface Registration {
  origin: LibraryEntry["origin"];
  now: string;
  newId: () => string;
}

/**
 * Register the book in the legacy slot exactly once, refresh its portable
 * identity, and associate retained records. Never rewrites book, history or
 * stage records. Returns null, associating everything as legacy, when the
 * installation has no current book.
 */
export async function registerSlot(
  t: LibraryTables,
  { origin, now, newId }: Registration,
): Promise<LibraryEntry | null> {
  const listing = await readLibrary(t);
  const existing = slotEntry(listing);
  const head = await t.heads.get(LEGACY_SLOT_KEY);
  // Upgrade transactions are untyped, so the pointer is checked here too.
  if (!head || typeof head.datasetId !== "string" || !head.datasetId) {
    await reconcileSlot(t, null);
    return null;
  }
  const dataset = await t.books.get(head.datasetId);
  const bookId = portableBookId(dataset?.payload);
  let entry = existing;
  if (!entry) {
    entry = {
      version: LIBRARY_ENTRY_VERSION,
      id: newId(),
      storageKey: LEGACY_SLOT_KEY,
      bookId,
      registeredAt: now,
      origin,
      trashedAt: null,
    };
    await t.library.add({ id: entry.id, payload: entry });
  } else if (entry.bookId !== bookId) {
    entry = { ...entry, bookId };
    await t.library.put({ id: entry.id, payload: entry });
  }
  await reconcileSlot(t, entry);
  return entry;
}

/**
 * The legacy-slot entry, registering it first if a current book exists
 * without one. Unlike `registerSlot`, an existing entry is returned as is.
 */
export async function ensureSlot(
  t: LibraryTables,
  registration: Registration,
): Promise<LibraryEntry | null> {
  return (
    slotEntry(await readLibrary(t)) ?? (await registerSlot(t, registration))
  );
}
