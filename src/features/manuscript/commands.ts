import type { Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { absolutePosition } from "./anchors";
import type { Position } from "./notes";

export type EditorCommand =
  | { kind: "insert"; at: Position; text: string }
  | { kind: "delete"; from: Position; to: Position }
  | { kind: "split"; at: Position; newBlockId: string }
  | { kind: "merge"; leftBlockId: string }
  | { kind: "remove-block"; blockId: string };

function findBlock(doc: Node, id: string) {
  let result: { node: Node; offset: number } | undefined;
  doc.forEach((node, offset) => {
    if (node.attrs.id === id) result = { node, offset };
  });
  if (!result) throw new Error("Block does not exist.");
  return result;
}

export function applyCommand(
  transaction: Transaction,
  command: EditorCommand,
): Transaction {
  const doc = transaction.doc;
  switch (command.kind) {
    case "remove-block": {
      const { node, offset } = findBlock(doc, command.blockId);
      return transaction.delete(offset, offset + node.nodeSize);
    }
    case "insert":
      return transaction.insertText(
        command.text,
        absolutePosition(doc, command.at),
      );
    case "delete": {
      const from = absolutePosition(doc, command.from);
      const to = absolutePosition(doc, command.to);
      if (from > to) throw new Error("The deletion range is reversed.");
      return transaction.delete(from, to);
    }
    case "split": {
      if (
        !command.newBlockId ||
        Array.from(
          { length: doc.childCount },
          (_, i) => doc.child(i).attrs.id,
        ).includes(command.newBlockId)
      )
        throw new Error("New block ID must be unique.");
      const position = absolutePosition(doc, command.at);
      transaction.split(position);
      return transaction.setNodeAttribute(
        position + 1,
        "id",
        command.newBlockId,
      );
    }
    case "merge": {
      const { node, offset } = findBlock(doc, command.leftBlockId);
      return transaction.join(offset + node.nodeSize);
    }
  }
}
