import { rootNode, type MindMap, type MindMapNode } from "./mind-map";

/** Rendered node size and spacing in layout units; never persisted. */
export const NODE_SIZE = { width: 180, height: 44 } as const;
const SPACING = { column: 240, row: 64, margin: 40 } as const;

export interface PlacedNode {
  node: MindMapNode;
  depth: number;
  x: number;
  y: number;
  hasChildren: boolean;
}
export interface MapLayout {
  nodes: PlacedNode[];
  /** Parent-to-child branches between visible nodes. */
  edges: { from: PlacedNode; to: PlacedNode }[];
  width: number;
  height: number;
}

/**
 * A left-to-right tree layout derived from structure alone: depth sets the
 * column, leaves take successive rows and parents centre on their children.
 * Descendants of collapsed nodes are hidden. Deep maps are laid out without
 * recursion.
 */
export function layoutMap(map: MindMap): MapLayout {
  const root = rootNode(map);
  if (!root) return { nodes: [], edges: [], width: 0, height: 0 };
  const kidsOf = new Map<string, MindMapNode[]>();
  for (const node of map.nodes) {
    if (node.parentId === null) continue;
    const siblings = kidsOf.get(node.parentId) ?? [];
    siblings.push(node);
    kidsOf.set(node.parentId, siblings);
  }
  const children = (node: MindMapNode) =>
    node.collapsed ? [] : (kidsOf.get(node.id) ?? []);
  // Depth-first pre-order of visible nodes, iteratively.
  const order: { node: MindMapNode; depth: number }[] = [];
  const stack = [{ node: root, depth: 0 }];
  while (stack.length) {
    const entry = stack.pop();
    if (!entry) break;
    order.push(entry);
    const next = children(entry.node).map((node) => ({
      node,
      depth: entry.depth + 1,
    }));
    stack.push(...next.reverse());
  }
  const placed = new Map<string, PlacedNode>();
  let row = 0;
  // Post-order: children are placed before their parent.
  for (const { node, depth } of [...order].reverse()) {
    const kids = children(node).flatMap((child) => placed.get(child.id) ?? []);
    const y = kids.length
      ? ((kids[0]?.y ?? 0) + (kids.at(-1)?.y ?? 0)) / 2
      : SPACING.margin + row++ * SPACING.row;
    placed.set(node.id, {
      node,
      depth,
      x: SPACING.margin + depth * SPACING.column,
      y,
      hasChildren: kidsOf.has(node.id),
    });
  }
  // Leaves were numbered bottom-up; mirror rows so map order reads downward.
  const top = SPACING.margin;
  const bottom = SPACING.margin + Math.max(0, row - 1) * SPACING.row;
  const nodes = order.flatMap(({ node }) => {
    const item = placed.get(node.id);
    return item ? [{ ...item, y: top + bottom - item.y }] : [];
  });
  const byId = new Map(nodes.map((item) => [item.node.id, item]));
  const edges = nodes.flatMap((to) => {
    const from = to.node.parentId ? byId.get(to.node.parentId) : undefined;
    return from ? [{ from, to }] : [];
  });
  return {
    nodes,
    edges,
    width:
      Math.max(...nodes.map((item) => item.x)) +
      NODE_SIZE.width +
      SPACING.margin,
    height: bottom + NODE_SIZE.height + SPACING.margin,
  };
}
