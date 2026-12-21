import type { EditingControl } from "../book";
import { trashedAt, type LibraryEntry } from "./library-entry";

/**
 * A novel must stay in Trash at least this long before it can be removed
 * permanently. Measured in elapsed time from the recorded Trash time, so the
 * boundary is the same in every time zone.
 */
export const TRASH_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_MS = TRASH_RETENTION_DAYS * DAY_MS;

/** The earliest time a novel moved to Trash at `movedAt` may be removed. */
export function removableFrom(movedAt: string): string {
  return new Date(Date.parse(movedAt) + RETENTION_MS).toISOString();
}

/** Whether the retention period is over; exactly 30 days is enough. */
export function isRemovable(movedAt: string, now: string): boolean {
  return Date.parse(now) >= Date.parse(movedAt) + RETENTION_MS;
}

export type RemovalRefusal = "not-trashed" | "changed" | "too-soon" | "editing";

const REFUSALS: Record<RemovalRefusal, string> = {
  "not-trashed":
    "This novel is no longer in Trash, so it was not removed. Nothing was changed.",
  changed:
    "This novel changed in another tab, so it was not removed. Review Trash and try again.",
  "too-soon": `A novel can be removed permanently only after ${TRASH_RETENTION_DAYS} days in Trash. Nothing was changed.`,
  editing:
    "This novel is open in another tab, so it was not removed. Close that tab and try again.",
};

/** Permanent removal was refused against the current entry state. */
export class RemovalRefusedError extends Error {
  constructor(readonly reason: RemovalRefusal) {
    super(REFUSALS[reason]);
    this.name = "RemovalRefusedError";
  }
}

/**
 * Check, against the entry as committed now, that the novel the author
 * confirmed may be removed. `confirmedTrashedAt` is the Trash time the
 * confirmation showed: a restore and a later move to Trash is a different
 * state the author has not confirmed.
 */
export function checkRemoval(
  entry: LibraryEntry,
  control: EditingControl,
  confirmedTrashedAt: string,
  now: string,
): void {
  const movedAt = trashedAt(entry);
  if (movedAt === null) throw new RemovalRefusedError("not-trashed");
  if (movedAt !== confirmedTrashedAt) throw new RemovalRefusedError("changed");
  if (!isRemovable(movedAt, now)) throw new RemovalRefusedError("too-soon");
  if (control.owner !== null) throw new RemovalRefusedError("editing");
}

/** Text for a removal failure, never exposing storage internals. */
export function removalFailure(error: unknown, fallback: string): string {
  return error instanceof RemovalRefusedError ? error.message : fallback;
}
