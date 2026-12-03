import type { Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import type { Note, Position } from "./notes";

export function absolutePosition(doc: Node, position: Position): number {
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

export function mapNotes(notes: Note[], transaction: Transaction): Note[] {
  return notes.map((note) => {
    const anchor = note.anchor;
    if (anchor.kind === "range") {
      const start = transaction.mapping.map(
        absolutePosition(transaction.before, anchor.from),
        1,
      );
      const end = transaction.mapping.map(
        absolutePosition(transaction.before, anchor.to),
        -1,
      );
      const from = semanticPosition(transaction.doc, start);
      const to = semanticPosition(transaction.doc, end);
      if (
        from &&
        to &&
        start < end &&
        transaction.doc.textBetween(start, end, "", "").length > 0
      )
        return { ...note, anchor: { ...anchor, from, to } };
      return detach(note, anchor);
    }
    if (anchor.kind === "picture") {
      let exists = false;
      transaction.doc.forEach((node) => {
        if (node.type.name === "picture" && node.attrs.id === anchor.blockId)
          exists = true;
      });
      if (!exists) return detach(note, anchor);
    }
    return note;
  });
}

function detach(
  note: Note,
  previous: Extract<Note["anchor"], { kind: "range" | "picture" }>,
): Note {
  return {
    ...note,
    anchor: { kind: "detached", previous, reason: "content-removed" },
  };
}

export function validateAnchors(doc: Node, notes: Note[]): void {
  for (const note of notes) {
    if (
      note.anchor.kind === "range" &&
      absolutePosition(doc, note.anchor.from) >=
        absolutePosition(doc, note.anchor.to)
    )
      throw new Error(
        "A passage attachment must have an ordered, nonempty range.",
      );
    if (note.anchor.kind === "picture") {
      const blockId = note.anchor.blockId;
      let found = false;
      doc.forEach((node) => {
        if (node.type.name === "picture" && node.attrs.id === blockId)
          found = true;
      });
      if (!found)
        throw new Error("A picture attachment must reference a picture.");
    }
  }
}
