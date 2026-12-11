import {
  brainstormingTrash,
  purgeBrainstormingTrash,
  vanishedBrainstormingKeys,
} from "../brainstorming/content";
import { allChapters, type WritingBook } from "./writing-book";

/**
 * Removed chapters, cards, connections, maps and branches are kept at least
 * this long. Afterwards they become eligible for permanent removal, which
 * happens only when the author explicitly asks for it.
 */
export const TRASH_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface TrashItem {
  key: string;
  kind: "chapter" | "card" | "connection" | "map" | "branch";
  title: string;
  removedAt: string;
  /** When permanent removal may first be chosen. */
  eligibleAt: string;
  requires: string[];
}

const eligibleAt = (removedAt: string) =>
  new Date(Date.parse(removedAt) + TRASH_RETENTION_DAYS * DAY_MS).toISOString();

/** Every top-level trash entry of the book, with its retention date. */
export function trashItems(book: WritingBook): TrashItem[] {
  const chapters = book.trash.map(({ chapter, removedAt }) => ({
    key: `chapter:${chapter.id}`,
    kind: "chapter" as const,
    title: chapter.title,
    removedAt,
    requires: [],
  }));
  return [
    ...chapters,
    ...brainstormingTrash(book.ideaBoard, book.mindMaps),
  ].map((item) => ({ ...item, eligibleAt: eligibleAt(item.removedAt) }));
}

/**
 * Items eligible for permanent removal at `now`, closed under the items each
 * one requires. An item whose required companion is still within its
 * retention period stays until both are eligible.
 */
export function expiredTrash(book: WritingBook, now: string): TrashItem[] {
  const items = trashItems(book);
  const byKey = new Map(items.map((item) => [item.key, item]));
  const eligible = new Set(
    items
      .filter((item) => Date.parse(item.eligibleAt) <= Date.parse(now))
      .map((item) => item.key),
  );
  let changed = true;
  while (changed) {
    changed = false;
    for (const key of eligible)
      if (byKey.get(key)?.requires.some((other) => !eligible.has(other))) {
        eligible.delete(key);
        changed = true;
      }
  }
  return items.filter((item) => eligible.has(item.key));
}

/**
 * Permanently remove the named trash entries. Notes of removed chapters go
 * with them, and links to those chapters are dropped; writing activity is
 * kept so progress history stays interpretable through captured titles.
 */
export function purgeTrash(
  book: WritingBook,
  keys: ReadonlySet<string>,
): WritingBook {
  const gone = new Set(
    book.trash
      .filter(({ chapter }) => keys.has(`chapter:${chapter.id}`))
      .map(({ chapter }) => chapter.id),
  );
  return {
    ...book,
    trash: book.trash.filter(({ chapter }) => !gone.has(chapter.id)),
    notes: book.notes.filter((note) => !gone.has(note.chapterId)),
    ...purgeBrainstormingTrash(book.ideaBoard, book.mindMaps, keys, gone),
  };
}

/** Trash entries of `current` that appear nowhere in `next`. */
export function vanishedTrashKeys(
  current: WritingBook,
  next: WritingBook,
): string[] {
  const chapters = new Set(allChapters(next).map((chapter) => chapter.id));
  return [
    ...current.trash
      .filter(({ chapter }) => !chapters.has(chapter.id))
      .map(({ chapter }) => `chapter:${chapter.id}`),
    ...vanishedBrainstormingKeys(current, next),
  ];
}

const equal = (left: unknown, right: unknown) =>
  JSON.stringify(left) === JSON.stringify(right);

/**
 * A save that removes trash permanently must be exactly the purge of
 * entries that were eligible at commit time, and change nothing else.
 */
export function validateTrashPurge(
  current: WritingBook,
  next: WritingBook,
  keys: readonly string[],
  now: string,
): void {
  const eligible = new Set(expiredTrash(current, now).map((item) => item.key));
  if (keys.some((key) => !eligible.has(key)))
    throw new Error(
      `Removed items are kept for at least ${TRASH_RETENTION_DAYS} days before they can be removed permanently.`,
    );
  if (!equal(next, purgeTrash(current, new Set(keys))))
    throw new Error(
      "Permanent removal must remove only eligible trash and change nothing else.",
    );
}
