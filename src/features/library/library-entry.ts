import { z } from "zod";
import type { CatalogSummary } from "./catalog-summary";

/**
 * Library entries are local catalog records. Each has a stable local
 * identity, separate from the portable book identity carried in backups, so
 * two copies of the same portable book can later coexist as separate entries.
 */
export const LIBRARY_ENTRY_VERSION = 2;
export const RECORD_ASSOCIATION_VERSION = 1;

/**
 * The storage key of the single head and editing-control rows that existed
 * before the library. The migrated or first-created entry keeps using it, so
 * compatibility entry points and the library resolve the same rows.
 */
export const LEGACY_SLOT_KEY = "active";

export const LIBRARY_ENTRY_ORIGINS = [
  "migrated",
  "created",
  "restored",
] as const;

const identity = z.string().min(1);

const entryFields = {
  /** Stable local identity; never reused and independent of ordering. */
  id: identity,
  /** Key of this entry's head and editing-control rows. */
  storageKey: identity,
  /**
   * Portable identity of the book in the entry's head dataset, or null when
   * that dataset could not be read. Its content remains preserved.
   */
  bookId: identity.nullable(),
  registeredAt: z.iso.datetime(),
  origin: z.enum(LIBRARY_ENTRY_ORIGINS),
};

/**
 * Version 1 rows predate book Trash and are read as never trashed. They are
 * not rewritten merely to upgrade them. Version 2 records when the entry was
 * moved to Trash, so a build that cannot honor Trash reads it as unreadable
 * instead of opening it for writing.
 */
export const libraryEntrySchema = z.discriminatedUnion("version", [
  z.strictObject({ version: z.literal(1), ...entryFields }),
  z.strictObject({
    version: z.literal(LIBRARY_ENTRY_VERSION),
    ...entryFields,
    trashedAt: z.iso.datetime().nullable(),
  }),
]);
export type LibraryEntry = z.infer<typeof libraryEntrySchema>;

/** When the entry was moved to Trash, or null while it is on the bookshelf. */
export function trashedAt(entry: LibraryEntry): string | null {
  return entry.version === LIBRARY_ENTRY_VERSION ? entry.trashedAt : null;
}

export const LEGACY_REASONS = [
  /** The record holds a different portable book from the entry's. */
  "other-book",
  /** The record could not be read; it is kept for recovery. */
  "unreadable",
  /** No current book existed when the record was associated. */
  "no-current-book",
] as const;
export type LegacyReason = (typeof LEGACY_REASONS)[number];

export const recordOwnerSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("entry"), entryId: identity }),
  z.strictObject({ kind: z.literal("legacy"), reason: z.enum(LEGACY_REASONS) }),
]);
export type RecordOwner = z.infer<typeof recordOwnerSchema>;

/** Stores whose records belong to a library entry or to legacy recovery. */
export const ASSOCIATED_STORES = ["books", "recovery", "stages"] as const;
export type AssociatedStore = (typeof ASSOCIATED_STORES)[number];

export const recordAssociationSchema = z.strictObject({
  version: z.literal(RECORD_ASSOCIATION_VERSION),
  store: z.enum(ASSOCIATED_STORES),
  recordId: identity,
  owner: recordOwnerSchema,
});
export type RecordAssociation = z.infer<typeof recordAssociationSchema>;

/** The association key, which keeps one association per stored record. */
export const associationKey = (store: AssociatedStore, recordId: string) =>
  `${store}:${recordId}`;

const portableSchema = z.looseObject({
  book: z.looseObject({ id: identity }),
});

/**
 * The portable book identity in a saved-book envelope of any schema version,
 * or null when even the envelope is unreadable. Never validates content, so
 * unknown versions are classified without being converted.
 */
export function portableBookId(saved: unknown): string | null {
  const parsed = portableSchema.safeParse(saved);
  return parsed.success ? parsed.data.book.id : null;
}

/** Which entry, if any, a saved-book envelope belongs to. */
export function classifyRecord(
  saved: unknown,
  entry: Pick<LibraryEntry, "id" | "bookId"> | null,
): RecordOwner {
  const bookId = portableBookId(saved);
  if (bookId === null) return { kind: "legacy", reason: "unreadable" };
  if (!entry) return { kind: "legacy", reason: "no-current-book" };
  if (entry.bookId !== bookId) return { kind: "legacy", reason: "other-book" };
  return { kind: "entry", entryId: entry.id };
}

/** A stored entry row, validated without letting one bad row hide others. */
export type LibraryLookup =
  | { kind: "available"; entry: LibraryEntry }
  | { kind: "unreadable"; entryId: string }
  | { kind: "missing"; entryId: string };

export interface LibraryListing {
  entries: LibraryEntry[];
  /** IDs of stored entries that could not be read; their data is preserved. */
  unreadable: string[];
}

/** Read access to local library entries; writes stay with their adapters. */
export interface BookLibrary {
  entries(): Promise<LibraryListing>;
  find(entryId: string): Promise<LibraryLookup>;
  summary(entryId: string): Promise<CatalogSummary | null>;
}

/** Validate stored entry rows independently of one another. */
export function readListing(
  rows: readonly { id: string; payload: unknown }[],
): LibraryListing {
  const listing: LibraryListing = { entries: [], unreadable: [] };
  for (const row of rows) {
    const parsed = libraryEntrySchema.safeParse(row.payload);
    if (parsed.success && parsed.data.id === row.id)
      listing.entries.push(parsed.data);
    else listing.unreadable.push(row.id);
  }
  return listing;
}

/** Exactly the entry using the legacy slot, or null when none is registered. */
export function slotEntry(listing: LibraryListing): LibraryEntry | null {
  const matches = listing.entries.filter(
    (entry) => entry.storageKey === LEGACY_SLOT_KEY,
  );
  if (matches.length > 1)
    throw new Error(
      "More than one library entry claims the current book. Stored data is preserved; download a storage diagnostic.",
    );
  if (!matches.length && listing.unreadable.length)
    throw new Error(
      "The book library could not be read, so nothing was changed. Stored data is preserved; download a storage diagnostic.",
    );
  return matches[0] ?? null;
}
