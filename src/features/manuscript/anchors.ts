import type { Node } from "prosemirror-model";
import { Selection, type Transaction } from "prosemirror-state";
import type { NoteAnchor, Position, RangeAnchor } from "./notes";
import { contextOf, excerptOf, PASSAGE_BLOCK_SEPARATOR } from "./passage-text";

type Anchored = { anchor: NoteAnchor };

/** The editor position of a stable position, or undefined if it is gone. */
export function findPosition(
  doc: Node,
  position: Position,
): number | undefined {
  let result: number | undefined;
  doc.forEach((node, offset) => {
    if (
      node.attrs.id === position.blockId &&
      node.isTextblock &&
      Number.isInteger(position.offset) &&
      position.offset >= 0 &&
      position.offset <= node.content.size
    )
      result = offset + 1 + position.offset;
  });
  return result;
}

export function absolutePosition(doc: Node, position: Position): number {
  const result = findPosition(doc, position);
  if (result === undefined)
    throw new Error("The passage position is not in the document.");
  return result;
}

function semanticPosition(doc: Node, position: number): Position | undefined {
  let result: Position | undefined;
  doc.forEach((node, offset) => {
    if (
      node.isTextblock &&
      position >= offset + 1 &&
      position <= offset + 1 + node.content.size &&
      typeof node.attrs.id === "string"
    )
      result = { blockId: node.attrs.id, offset: position - offset - 1 };
  });
  return result;
}

/**
 * Describe the text between two editor positions, or undefined when the
 * positions are not inside text blocks or enclose no characters.
 */
export function rangeAnchorAt(
  doc: Node,
  start: number,
  end: number,
): RangeAnchor | undefined {
  const from = semanticPosition(doc, start);
  const to = semanticPosition(doc, end);
  if (!from || !to || start >= end) return;
  if (doc.textBetween(start, end, "", "").length === 0) return;
  const $start = doc.resolve(start);
  const $end = doc.resolve(end);
  return {
    kind: "range",
    from,
    to,
    excerpt: excerptOf(doc.textBetween(start, end, PASSAGE_BLOCK_SEPARATOR)),
    context: contextOf(
      $start.parent.textBetween(0, $start.parentOffset),
      $end.parent.textBetween($end.parentOffset, $end.parent.content.size),
    ),
  };
}

/** Narrow a selection to the text blocks it covers, then describe it. */
export function selectionAnchor(
  doc: Node,
  from: number,
  to: number,
): RangeAnchor | undefined {
  const start = doc.resolve(from).parent.isTextblock
    ? from
    : Selection.findFrom(doc.resolve(from), 1, true)?.from;
  const end = doc.resolve(to).parent.isTextblock
    ? to
    : Selection.findFrom(doc.resolve(to), -1, true)?.to;
  if (start === undefined || end === undefined) return;
  return rangeAnchorAt(doc, start, end);
}

function hasPicture(doc: Node, blockId: string): boolean {
  let found = false;
  doc.forEach((node) => {
    if (node.type.name === "picture" && node.attrs.id === blockId) found = true;
  });
  return found;
}

/** Map one anchor through a transaction, detaching it if its content went. */
export function mapAnchor(
  anchor: NoteAnchor,
  transaction: Transaction,
): NoteAnchor {
  if (anchor.kind === "range") {
    const start = transaction.mapping.map(
      absolutePosition(transaction.before, anchor.from),
      1,
    );
    const end = transaction.mapping.map(
      absolutePosition(transaction.before, anchor.to),
      -1,
    );
    return rangeAnchorAt(transaction.doc, start, end) ?? detach(anchor);
  }
  if (anchor.kind === "picture" && !hasPicture(transaction.doc, anchor.blockId))
    return detach(anchor);
  return anchor;
}

export function mapNotes<T extends Anchored>(
  notes: T[],
  transaction: Transaction,
): T[] {
  return notes.map((note) => ({
    ...note,
    anchor: mapAnchor(note.anchor, transaction),
  }));
}

function detach(
  previous: Extract<NoteAnchor, { kind: "range" | "picture" }>,
): NoteAnchor {
  return { kind: "detached", previous, reason: "content-removed" };
}

export function validateAnchors(doc: Node, notes: Anchored[]): void {
  for (const note of notes) {
    if (
      note.anchor.kind === "range" &&
      absolutePosition(doc, note.anchor.from) >=
        absolutePosition(doc, note.anchor.to)
    )
      throw new Error(
        "A passage attachment must have an ordered, nonempty range.",
      );
    if (note.anchor.kind === "picture" && !hasPicture(doc, note.anchor.blockId))
      throw new Error("A picture attachment must reference a picture.");
  }
}
