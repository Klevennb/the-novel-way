import { childNodes, type MindMap } from "./mind-map";
import type { MindMapCommand } from "./mind-map-commands";

export type StructuralMove = "up" | "down" | "indent" | "outdent";
export type MoveResult =
  | { kind: "move"; command: MindMapCommand; announcement: string }
  | { kind: "refused"; message: string };

const refused = (message: string): MoveResult => ({ kind: "refused", message });

/**
 * The keyboard moves shared by the outline and the node panel, expressed as
 * one validated `move-node` command each: reorder among siblings, indent
 * under the previous sibling, or outdent to follow the parent.
 */
export function structuralMove(
  map: MindMap,
  id: string,
  move: StructuralMove,
): MoveResult {
  const node = map.nodes.find((item) => item.id === id);
  if (!node) return refused("This node is no longer in the map.");
  if (node.parentId === null)
    return refused("The central topic cannot be moved.");
  const siblings = childNodes(map.nodes, node.parentId);
  const index = siblings.findIndex((item) => item.id === id);
  const command = (parentId: string, at: number): MindMapCommand => ({
    kind: "move-node",
    mapId: map.id,
    id,
    parentId,
    index: at,
  });
  switch (move) {
    case "up":
    case "down": {
      const to = index + (move === "up" ? -1 : 1);
      if (to < 0 || to >= siblings.length)
        return refused(
          `${node.title} is already ${move === "up" ? "first" : "last"} among its branches.`,
        );
      return {
        kind: "move",
        command: command(node.parentId, to),
        announcement: `Moved ${node.title} ${move} to position ${to + 1} of ${siblings.length}.`,
      };
    }
    case "indent": {
      const previous = siblings[index - 1];
      if (!previous)
        return refused(`${node.title} has no earlier branch to move under.`);
      return {
        kind: "move",
        command: command(
          previous.id,
          childNodes(map.nodes, previous.id).length,
        ),
        announcement: `Moved ${node.title} under ${previous.title}.`,
      };
    }
    case "outdent": {
      const parent = map.nodes.find((item) => item.id === node.parentId);
      if (!parent?.parentId)
        return refused(
          `${node.title} is already a main branch of the central topic.`,
        );
      const grand = childNodes(map.nodes, parent.parentId);
      const grandparent = map.nodes.find((item) => item.id === parent.parentId);
      return {
        kind: "move",
        command: command(
          parent.parentId,
          grand.findIndex((item) => item.id === parent.id) + 1,
        ),
        announcement: `Moved ${node.title} out to follow ${parent.title} under ${grandparent?.title ?? "its parent"}.`,
      };
    }
  }
}
