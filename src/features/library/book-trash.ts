import type { EditingControl } from "../book";
import type { CatalogSummary } from "./catalog-summary";
import {
  LIBRARY_ENTRY_VERSION,
  trashedAt,
  type LibraryEntry,
} from "./library-entry";
import { shelfTitle } from "./shelf-search";

export type TrashRefusal =
  "editing" | "already-trashed" | "not-trashed" | "control-limit";

const REFUSALS: Record<TrashRefusal, string> = {
  editing:
    "This novel is open for writing in another tab, so nothing was moved. Use Bookshelf in that tab to save and close it, then try again.",
  "already-trashed": "This novel is already in Trash.",
  "not-trashed": "This novel is no longer in Trash. Nothing was changed.",
  "control-limit":
    "Editing control limit reached, so nothing was changed. Download a full backup before continuing.",
};

/** A Trash command was refused against the current entry state. */
export class TrashRefusedError extends Error {
  constructor(readonly reason: TrashRefusal) {
    super(REFUSALS[reason]);
    this.name = "TrashRefusedError";
  }
}

/** The entry and editing control to commit together for one Trash change. */
export interface TrashChange {
  entry: LibraryEntry;
  control: EditingControl;
}

/**
 * Advancing the generation fences every writer that observed the previous
 * control, so a delayed claim or save cannot follow a Trash change.
 */
function fenced(control: EditingControl): EditingControl {
  if (control.generation >= Number.MAX_SAFE_INTEGER)
    throw new TrashRefusedError("control-limit");
  return { owner: null, generation: control.generation + 1 };
}

/**
 * Move an entry to Trash. Refused while any tab holds editing control,
 * because its pending work could not be saved afterwards.
 */
export function moveEntryToTrash(
  entry: LibraryEntry,
  control: EditingControl,
  now: string,
): TrashChange {
  if (trashedAt(entry) !== null) throw new TrashRefusedError("already-trashed");
  if (control.owner !== null) throw new TrashRefusedError("editing");
  return {
    entry: { ...entry, version: LIBRARY_ENTRY_VERSION, trashedAt: now },
    control: fenced(control),
  };
}

/** Return a trashed entry to the bookshelf with the same identity and data. */
export function restoreEntryFromTrash(
  entry: LibraryEntry,
  control: EditingControl,
): TrashChange {
  if (trashedAt(entry) === null) throw new TrashRefusedError("not-trashed");
  return {
    entry: { ...entry, version: LIBRARY_ENTRY_VERSION, trashedAt: null },
    control: fenced(control),
  };
}

/** One novel in book Trash: a validated summary, or null when unavailable. */
export interface TrashedNovel {
  id: string;
  summary: CatalogSummary | null;
  trashedAt: string;
}

/** Most recently trashed first, then by entry ID for a stable order. */
export function trashOrder(novels: readonly TrashedNovel[]): TrashedNovel[] {
  return [...novels].sort(
    (a, b) =>
      b.trashedAt.localeCompare(a.trashedAt) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export function trashedTitle(novel: Pick<TrashedNovel, "summary">): string {
  return novel.summary ? shelfTitle(novel.summary) : "Unavailable novel";
}

/** Text for a Trash command failure, never exposing storage internals. */
export function trashFailure(error: unknown, fallback: string): string {
  return error instanceof TrashRefusedError ? error.message : fallback;
}
