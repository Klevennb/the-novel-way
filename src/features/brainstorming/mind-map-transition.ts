import type {
  MindMap,
  MindMapNode,
  MindMaps,
  TrashedBranch,
  TrashedMindMap,
} from "./mind-map";
import { siblingIndex } from "./mind-map-nodes";
import { checkEntities, equal } from "./trash-preservation";

const fail = (message: string): never => {
  throw new Error(`Mind map nodes ${message}`);
};
const branchId = (entry: TrashedBranch) => entry.nodes[0]?.id ?? "";

/**
 * Nodes of a map that stays live: committed nodes stay live or move, unchanged,
 * into a removed branch; branches in trash are immutable; restored branches
 * return unchanged.
 */
function checkNodes(current: MindMap, next: MindMap): void {
  const liveNow = new Map(current.nodes.map((node) => [node.id, node]));
  const liveNext = new Map(next.nodes.map((node) => [node.id, node]));
  const trashNext = new Map(
    next.nodeTrash.map((item) => [branchId(item), item]),
  );
  const committedTrash = new Set(current.nodeTrash.map(branchId));
  const trashedNext = new Map<string, MindMapNode>(
    next.nodeTrash.flatMap((item) => item.nodes.map((node) => [node.id, node])),
  );
  for (const node of current.nodes)
    if (!liveNext.has(node.id) && !equal(trashedNext.get(node.id), node))
      fail("must be preserved unchanged in recoverable trash.");
  for (const entry of current.nodeTrash) {
    const kept = trashNext.get(branchId(entry));
    if (kept && !equal(kept, entry)) fail("trash cannot change.");
    if (
      !kept &&
      entry.nodes.some((node) => !equal(liveNext.get(node.id), node))
    )
      fail("must be restored unchanged.");
  }
  for (const entry of next.nodeTrash) {
    if (committedTrash.has(branchId(entry))) continue;
    const [root] = entry.nodes;
    if (!root || entry.nodes.some((node) => !equal(liveNow.get(node.id), node)))
      fail("cannot enter trash before they are saved.");
    else if (siblingIndex(current.nodes, root) !== entry.index)
      fail("trash must keep the branch's original position.");
  }
}

/** Preservation rules for a mind-map change, against the committed maps. */
export function validateMindMapsTransition(
  current: MindMaps,
  next: MindMaps,
): void {
  checkEntities<MindMap, TrashedMindMap>(
    "Mind maps",
    { id: (map) => map.id, trashed: (entry) => entry.map },
    { live: current.maps, trash: current.mapTrash },
    { live: next.maps, trash: next.mapTrash },
  );
  for (const map of current.maps) {
    const kept = next.maps.find((item) => item.id === map.id);
    if (kept) checkNodes(map, kept);
  }
}
