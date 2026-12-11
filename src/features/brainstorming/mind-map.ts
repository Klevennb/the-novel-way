import { z } from "zod";

/**
 * Named mind maps are author-only brainstorming material embedded in the book
 * snapshot, separate from the idea board. Each map is one tree of nodes under
 * a central topic. Removed branches and maps stay in persistent trash with
 * their descendants, sibling order, chapter links and layout state.
 */

/** Saved zoom is a whole percentage within these bounds. */
export const MAP_ZOOM = { min: 25, max: 300, step: 25, initial: 100 } as const;
/** Saved pan offsets are whole layout units within ±this limit. */
export const MAP_PAN_LIMIT = 20000;

export interface MapViewport {
  x: number;
  y: number;
  /** Percent: 100 is actual size. */
  zoom: number;
}
export interface MindMapNode {
  id: string;
  /** Null only for the map's central topic. */
  parentId: string | null;
  title: string;
  body: string;
  /** Layout state: descendants are hidden while collapsed. */
  collapsed: boolean;
  /** Stable chapter identities, never chapter positions. */
  chapterIds: string[];
}
export interface TrashedBranch {
  /** The branch root first, keeping its original parent, then descendants. */
  nodes: MindMapNode[];
  /** The branch root's index among its siblings when it was removed. */
  index: number;
  removedAt: string;
}
export interface MindMap {
  id: string;
  name: string;
  /** Sibling order is the order of nodes with the same parent. */
  nodes: MindMapNode[];
  viewport: MapViewport;
  nodeTrash: TrashedBranch[];
}
export interface TrashedMindMap {
  map: MindMap;
  /** The map's list index when it was removed. */
  index: number;
  removedAt: string;
}
export interface MindMaps {
  maps: MindMap[];
  mapTrash: TrashedMindMap[];
}

export function emptyMindMaps(): MindMaps {
  return { maps: [], mapTrash: [] };
}
export function initialViewport(): MapViewport {
  return { x: 0, y: 0, zoom: MAP_ZOOM.initial };
}

const id = z.string().min(1);
const index = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const pan = z.number().int().min(-MAP_PAN_LIMIT).max(MAP_PAN_LIMIT);
const nodeSchema = z.strictObject({
  id,
  parentId: id.nullable(),
  title: z.string().trim().min(1),
  body: z.string(),
  collapsed: z.boolean(),
  chapterIds: z.array(id),
});
export const viewportSchema = z.strictObject({
  x: pan,
  y: pan,
  zoom: z.number().int().min(MAP_ZOOM.min).max(MAP_ZOOM.max),
});
const mapSchema = z.strictObject({
  id,
  name: z.string().trim().min(1),
  nodes: z.array(nodeSchema).min(1),
  viewport: viewportSchema,
  nodeTrash: z.array(
    z.strictObject({
      nodes: z.array(nodeSchema).min(1),
      index,
      removedAt: z.iso.datetime(),
    }),
  ),
});

/** Shape only; tree structure and references are checked by `mindMapIssues`. */
export const mindMapsSchema = z.strictObject({
  maps: z.array(mapSchema),
  mapTrash: z.array(
    z.strictObject({ map: mapSchema, index, removedAt: z.iso.datetime() }),
  ),
}) satisfies z.ZodType<MindMaps>;

export function allMaps(mindMaps: MindMaps): MindMap[] {
  return [...mindMaps.maps, ...mindMaps.mapTrash.map((item) => item.map)];
}
/** Every node a map keeps, live or in a removed branch. */
export function mapNodes(map: MindMap): MindMapNode[] {
  return [...map.nodes, ...map.nodeTrash.flatMap((item) => item.nodes)];
}
export function rootNode(map: MindMap): MindMapNode | undefined {
  return map.nodes.find((node) => node.parentId === null);
}
export function childNodes(
  nodes: readonly MindMapNode[],
  parentId: string,
): MindMapNode[] {
  return nodes.filter((node) => node.parentId === parentId);
}

/** `rootId` and every node that descends from it through `nodes`. */
export function branchIds(
  nodes: readonly MindMapNode[],
  rootId: string,
): Set<string> {
  const children = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parentId === null) continue;
    const siblings = children.get(node.parentId) ?? [];
    siblings.push(node.id);
    children.set(node.parentId, siblings);
  }
  const reached = new Set([rootId]);
  const queue = [rootId];
  for (let at = 0; at < queue.length; at++)
    for (const child of children.get(queue[at] ?? "") ?? [])
      if (!reached.has(child)) {
        reached.add(child);
        queue.push(child);
      }
  return reached;
}

/**
 * True when every node descends from `rootId` through parents in `nodes`:
 * one connected tree without cycles.
 */
export function isTree(nodes: readonly MindMapNode[], rootId: string): boolean {
  return (
    nodes.some((node) => node.id === rootId) &&
    branchIds(nodes, rootId).size === nodes.length
  );
}

const unique = (values: string[]) => new Set(values).size === values.length;

function mapTreeIssues(map: MindMap): string[] {
  const issues: string[] = [];
  const roots = map.nodes.filter((node) => node.parentId === null);
  const root = roots[0];
  if (roots.length !== 1 || !root)
    issues.push("A mind map needs exactly one central topic.");
  else if (!isTree(map.nodes, root.id))
    issues.push("A mind map's nodes do not form one tree.");
  const known = new Set(mapNodes(map).map((node) => node.id));
  for (const { nodes } of map.nodeTrash) {
    const [branch] = nodes;
    if (
      !branch?.parentId ||
      !known.has(branch.parentId) ||
      nodes.some((node) => node.id === branch.parentId) ||
      !isTree(nodes, branch.id)
    )
      issues.push("A removed mind-map branch is not a recoverable tree.");
  }
  return issues;
}

/**
 * Structural and reference problems in otherwise well-formed mind maps.
 * `chapterIds` holds every chapter the book keeps, live or in trash.
 */
export function mindMapIssues(
  mindMaps: MindMaps,
  chapterIds: ReadonlySet<string>,
): string[] {
  const maps = allMaps(mindMaps);
  const nodes = maps.flatMap(mapNodes);
  const issues = maps.flatMap(mapTreeIssues);
  if (!unique(maps.map((map) => map.id)))
    issues.push("Duplicate mind map identity.");
  if (!unique(nodes.map((node) => node.id)))
    issues.push("Duplicate mind-map node identity.");
  if (nodes.some((node) => !unique(node.chapterIds)))
    issues.push("A mind-map node links a chapter twice.");
  if (nodes.some((node) => node.chapterIds.some((id) => !chapterIds.has(id))))
    issues.push("A mind-map node links an unknown chapter.");
  return issues;
}
