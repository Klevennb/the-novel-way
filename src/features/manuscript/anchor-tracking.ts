import type { Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { isHistoryTransaction } from "prosemirror-history";
import { mapAnchor } from "./anchors";
import type { NoteAnchor } from "./notes";

export type AnchoredItem = { id: string; anchor: NoteAnchor };
/**
 * A tracked anchor plus the stamp of its last explicit placement. Anchors live
 * in a document attribute so undo/redo restores them with the prose. Undo
 * restores the whole attribute, so stamps reveal anchors placed after the
 * undone step; those are mapped rather than rolled back or dropped.
 */
export interface Stamped<T extends AnchoredItem> {
  stamp: number;
  note: T;
}

/** Read the adapter-owned attribute. Content is validated when exported. */
export function stampedNotes<T extends AnchoredItem>(doc: Node): Stamped<T>[] {
  const value: unknown = doc.attrs.notes;
  return Array.isArray(value) ? (value as Stamped<T>[]) : [];
}

function mapped<T extends AnchoredItem>(
  item: Stamped<T>,
  transaction: Transaction,
): Stamped<T> {
  return {
    stamp: item.stamp,
    note: { ...item.note, anchor: mapAnchor(item.note.anchor, transaction) },
  };
}

/** Anchors after a content-changing transaction, before it is applied. */
export function anchorsAfter<T extends AnchoredItem>(
  transaction: Transaction,
): Stamped<T>[] {
  const current = stampedNotes<T>(transaction.before);
  if (!isHistoryTransaction(transaction))
    return current.map((item) => mapped(item, transaction));
  const restored = stampedNotes<T>(transaction.doc);
  return current.map(
    (item) =>
      restored.find(
        (candidate) =>
          candidate.note.id === item.note.id && candidate.stamp === item.stamp,
      ) ?? mapped(item, transaction),
  );
}

/** Key-order-insensitive JSON, since validated copies may reorder keys. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => (left < right ? -1 : 1))
      .map(([key, item]) => [key, canonical(item)]),
  );
}
const same = (left: unknown, right: unknown) =>
  JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));

/**
 * Adopt externally placed anchors. Unchanged anchors keep their stamps;
 * returns undefined when nothing differs.
 */
export function placeAnchors<T extends AnchoredItem>(
  current: Stamped<T>[],
  notes: T[],
  nextStamp: () => number,
): Stamped<T>[] | undefined {
  const next = notes.map((note) => {
    const existing = current.find((item) => item.note.id === note.id);
    return existing && same(existing.note, note)
      ? existing
      : { stamp: nextStamp(), note };
  });
  return same(next, current) ? undefined : next;
}
