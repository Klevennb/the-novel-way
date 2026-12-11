import { refuseMap } from "./mind-map-errors";
import {
  branchIds,
  childNodes,
  type MindMap,
  type MindMapNode,
} from "./mind-map";

/**
 * Tree operations on one map. Each returns a new map or throws without
 * changing its input. Sibling order is the order of nodes with the same
 * parent, so insertion only needs to be right relative to those siblings.
 */

export function liveNode(map: MindMap, id: string): MindMapNode {
  return (
    map.nodes.find((node) => node.id === id) ??
    refuseMap(
      "This node is no longer in the map. Restore its branch from trash first.",
    )
  );
}

/** The node and all of its live descendants, in map order. */
export function branchOf(
  nodes: readonly MindMapNode[],
  id: string,
): MindMapNode[] {
  const inside = branchIds(nodes, id);
  const root = nodes.find((node) => node.id === id);
  return [
    ...(root ? [root] : []),
    ...nodes.filter((node) => node.id !== id && inside.has(node.id)),
  ];
}

export function siblingIndex(
  nodes: readonly MindMapNode[],
  node: MindMapNode,
): number {
  return node.parentId === null
    ? 0
    : childNodes(nodes, node.parentId).findIndex((item) => item.id === node.id);
}

/** Insert `node` as child `index` of its parent, clamped to the siblings. */
export function insertChild(
  nodes: readonly MindMapNode[],
  node: MindMapNode,
  index: number,
): MindMapNode[] {
  const siblings =
    node.parentId === null ? [] : childNodes(nodes, node.parentId);
  const next = [...nodes];
  const before = siblings[Math.max(0, index)];
  const last = siblings.at(-1);
  const at = before
    ? next.indexOf(before)
    : last
      ? next.indexOf(last) + 1
      : next.length;
  next.splice(at, 0, node);
  return next;
}

export function replaceNode(map: MindMap, node: MindMapNode): MindMap {
  return {
    ...map,
    nodes: map.nodes.map((item) => (item.id === node.id ? node : item)),
  };
}

/**
 * Reparent or reorder a node. The central topic stays put, and a node can
 * never move under itself or one of its descendants.
 */
export function moveNode(
  map: MindMap,
  id: string,
  parentId: string,
  index: number,
): MindMap {
  const node = liveNode(map, id);
  if (node.parentId === null) refuseMap("The central topic cannot be moved.");
  liveNode(map, parentId);
  if (branchOf(map.nodes, id).some((item) => item.id === parentId))
    refuseMap("A node cannot move into its own branch.");
  if (!Number.isInteger(index) || index < 0)
    refuseMap("Choose a position among the new parent's branches.");
  const rest = map.nodes.filter((item) => item.id !== id);
  return { ...map, nodes: insertChild(rest, { ...node, parentId }, index) };
}

/** Move a branch, with its descendants and layout, into the map's trash. */
export function removeBranch(
  map: MindMap,
  id: string,
  removedAt: string,
): MindMap {
  const node = liveNode(map, id);
  if (node.parentId === null)
    refuseMap("The central topic cannot be removed. Remove the map instead.");
  const branch = branchOf(map.nodes, id);
  const removed = new Set(branch.map((item) => item.id));
  return {
    ...map,
    nodes: map.nodes.filter((item) => !removed.has(item.id)),
    nodeTrash: [
      ...map.nodeTrash,
      { nodes: branch, index: siblingIndex(map.nodes, node), removedAt },
    ],
  };
}

/**
 * Restore a removed branch unchanged under its original parent, at its
 * original sibling index clamped to the current siblings.
 */
export function restoreBranch(map: MindMap, id: string): MindMap {
  const entry =
    map.nodeTrash.find((item) => item.nodes[0]?.id === id) ??
    refuseMap("This branch is not in trash.");
  const [root, ...descendants] = entry.nodes;
  if (!root?.parentId) return refuseMap("This branch cannot be restored.");
  const parentId = root.parentId;
  if (!map.nodes.some((node) => node.id === parentId)) {
    const parent = map.nodeTrash
      .flatMap((item) => item.nodes)
      .find((node) => node.id === parentId);
    refuseMap(
      `Restore the branch "${parent?.title ?? "its parent"}" before restoring this one.`,
    );
  }
  return {
    ...map,
    nodes: [...insertChild(map.nodes, root, entry.index), ...descendants],
    nodeTrash: map.nodeTrash.filter((item) => item !== entry),
  };
}
