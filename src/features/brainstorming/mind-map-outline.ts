import { requiredElement } from "./board-controller";
import { childNodes, type MindMap } from "./mind-map";
import { layoutMap, type PlacedNode } from "./mind-map-layout";
import { structuralMove, type StructuralMove } from "./mind-map-moves";
import type { MapController, MindMapsSnapshot } from "./mind-map-controller";

const ALT_MOVES: Record<string, StructuralMove> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowRight: "indent",
  ArrowLeft: "outdent",
};

/**
 * The accessible outline: a tree of the map's visible nodes with one tab
 * stop. Arrows move focus and expand or collapse, Alt+arrows reorder, indent
 * and outdent, Delete removes a branch and Enter edits the node.
 */
export function mountMapOutline(
  root: HTMLElement,
  controller: MapController,
  editNode: () => void,
) {
  root.innerHTML = `<p class="idea-board-hint">Use the arrow keys to move through the outline; Right and Left expand and collapse. Alt with the arrow keys moves the selected branch up, down, in and out. Delete removes a branch; Enter edits the node.</p>
    <ul role="tree" class="mind-map-outline"></ul>`;
  const tree = requiredElement<HTMLUListElement>(root, "[role=tree]");
  let visible: PlacedNode[] = [];
  let key = "";

  const focusItem = (id: string) => {
    controller.selectNode(id);
    tree
      .querySelector<HTMLElement>(`[data-node-id="${CSS.escape(id)}"]`)
      ?.focus();
  };
  function toggle(map: MindMap, item: PlacedNode, collapsed: boolean): void {
    controller.execute(
      { kind: "set-collapsed", mapId: map.id, id: item.node.id, collapsed },
      `${collapsed ? "Collapsed" : "Expanded"} ${item.node.title}.`,
    );
  }
  function horizontal(map: MindMap, item: PlacedNode, right: boolean): void {
    const { node, hasChildren } = item;
    if (right) {
      if (hasChildren && node.collapsed) toggle(map, item, false);
      else if (hasChildren) {
        const first = childNodes(map.nodes, node.id)[0];
        if (first) focusItem(first.id);
      }
      return;
    }
    if (hasChildren && !node.collapsed) toggle(map, item, true);
    else if (node.parentId) focusItem(node.parentId);
  }
  function keydown(event: KeyboardEvent, item: PlacedNode): void {
    const map = controller.map();
    if (!map) return;
    const at = visible.findIndex((entry) => entry.node.id === item.node.id);
    const move = event.altKey ? ALT_MOVES[event.key] : undefined;
    if (move) {
      const result = structuralMove(map, item.node.id, move);
      if (result.kind === "move")
        controller.execute(result.command, result.announcement);
      else controller.announce(result.message);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const next = visible[at + (event.key === "ArrowDown" ? 1 : -1)];
      if (next) focusItem(next.node.id);
    } else if (event.key === "Home" || event.key === "End") {
      const next = event.key === "Home" ? visible[0] : visible.at(-1);
      if (next) focusItem(next.node.id);
    } else if (event.key === "ArrowRight" || event.key === "ArrowLeft")
      horizontal(map, item, event.key === "ArrowRight");
    else if (event.key === "Delete" && item.node.parentId)
      controller.execute(
        { kind: "remove-node", mapId: map.id, id: item.node.id },
        `Removed ${item.node.title} and its branches. They are in map trash.`,
      );
    else if (event.key === "Enter") editNode();
    else return;
    event.preventDefault();
  }

  function treeItem(item: PlacedNode, siblings: PlacedNode[]): HTMLLIElement {
    const { node } = item;
    const row = document.createElement("li");
    row.setAttribute("role", "treeitem");
    row.dataset.nodeId = node.id;
    row.setAttribute("aria-level", String(item.depth + 1));
    row.setAttribute("aria-setsize", String(siblings.length));
    row.setAttribute("aria-posinset", String(siblings.indexOf(item) + 1));
    if (item.hasChildren)
      row.setAttribute("aria-expanded", String(!node.collapsed));
    const selected = controller.selectedNodeId() === node.id;
    row.setAttribute("aria-selected", String(selected));
    row.tabIndex = selected ? 0 : -1;
    row.style.paddingInlineStart = `${item.depth * 1.5}rem`;
    row.textContent = node.title;
    if (node.body) {
      const body = document.createElement("span");
      body.className = "mind-map-outline-body";
      body.textContent = ` — ${node.body}`;
      row.append(body);
    }
    row.addEventListener("click", () => controller.selectNode(node.id));
    row.addEventListener("keydown", (event) => keydown(event, item));
    return row;
  }

  return {
    render(snapshot: MindMapsSnapshot): void {
      const map = controller.map();
      if (!map) return;
      tree.setAttribute("aria-label", `Outline of ${map.name}`);
      const next = JSON.stringify([
        map.id,
        map.nodes,
        controller.selectedNodeId(),
        snapshot.editable,
      ]);
      if (next === key) return;
      key = next;
      const refocus = tree.contains(root.ownerDocument.activeElement);
      visible = layoutMap(map).nodes;
      tree.replaceChildren(
        ...visible.map((item) =>
          treeItem(
            item,
            visible.filter(
              (entry) => entry.node.parentId === item.node.parentId,
            ),
          ),
        ),
      );
      if (!tree.querySelector("[tabindex='0']"))
        tree
          .querySelector<HTMLElement>("[role=treeitem]")
          ?.setAttribute("tabindex", "0");
      const selected = controller.selectedNodeId();
      if (refocus && selected)
        tree
          .querySelector<HTMLElement>(
            `[data-node-id="${CSS.escape(selected)}"]`,
          )
          ?.focus();
    },
  };
}
