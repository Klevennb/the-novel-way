import { requiredElement } from "./board-controller";
import { childNodes, type MindMap } from "./mind-map";
import { layoutMap, NODE_SIZE, type PlacedNode } from "./mind-map-layout";
import type { MapController, MindMapsSnapshot } from "./mind-map-controller";
import { mountMapViewport, VIEW_CONTROLS } from "./mind-map-viewport";

const SVG = "http://www.w3.org/2000/svg";
/** Pointer travel, in pixels, before a press becomes a drag. */
const DRAG_THRESHOLD = 4;

interface NodeDrag {
  pointerId: number;
  start: { x: number; y: number };
  id: string;
  element: HTMLElement;
  moved: boolean;
  target?: string;
}

/**
 * The visual map: an automatic tree layout with SVG branches, panned and
 * zoomed through a saved viewport. Dragging a node onto another reparents it
 * when released; Escape, pointer cancellation and lost capture cancel. Pan
 * and zoom buttons are the keyboard equivalents; the outline offers every
 * structural operation.
 */
export function mountMapCanvas(root: HTMLElement, controller: MapController) {
  root.innerHTML = `<p class="idea-board-hint">Drag the background to pan. Drag a branch onto another node to move it there; press Escape while dragging to cancel. The outline and Selected node controls do the same by keyboard.</p>
    ${VIEW_CONTROLS}
    <div class="mind-map-viewport"><div class="mind-map-stage"><svg aria-hidden="true" focusable="false"></svg></div></div>`;
  const viewportElement = requiredElement(root, ".mind-map-viewport");
  const stage = requiredElement(root, ".mind-map-stage");
  const svg = requiredElement<SVGSVGElement>(root, "svg");
  const view = mountMapViewport(root, viewportElement, stage, controller);
  let shownMapId: string | undefined;
  let latestLayout: ReturnType<typeof layoutMap> | undefined;
  let drag: NodeDrag | undefined;
  let suppressClick = false;
  let key = "";

  const clearTarget = () =>
    stage.querySelector(".drop-target")?.classList.remove("drop-target");
  function cancel(): void {
    view.cancel();
    if (!drag) return;
    drag.element.style.translate = "";
    drag.element.classList.remove("dragging");
    clearTarget();
    if (drag.moved) controller.announce("Move cancelled.");
    drag = undefined;
  }
  function dropTarget(event: PointerEvent, id: string): string | undefined {
    const found = root.ownerDocument
      .elementsFromPoint(event.clientX, event.clientY)
      .map((element) => element.closest<HTMLElement>("[data-node-id]"))
      .find((element) => element && element.dataset.nodeId !== id);
    return found?.dataset.nodeId;
  }
  function finishNode(map: MindMap, id: string, target: string): void {
    const node = map.nodes.find((item) => item.id === id);
    const parent = map.nodes.find((item) => item.id === target);
    if (!node || !parent) return;
    const index = childNodes(map.nodes, target).filter(
      (item) => item.id !== id,
    ).length;
    controller.execute(
      { kind: "move-node", mapId: map.id, id, parentId: target, index },
      `Moved ${node.title} under ${parent.title}.`,
    );
  }
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || (!drag && !view.cancel())) return;
    event.preventDefault();
    cancel();
  });

  function nodeElement(item: PlacedNode, map: MindMap): HTMLElement {
    const { node } = item;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `mind-map-node${node.parentId === null ? " mind-map-root" : ""}`;
    button.dataset.nodeId = node.id;
    button.textContent = node.title;
    button.style.left = `${item.x}px`;
    button.style.top = `${item.y}px`;
    if (controller.selectedNodeId() === node.id)
      button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => {
      if (suppressClick) suppressClick = false;
      else controller.selectNode(node.id);
    });
    button.addEventListener("pointerdown", (event) => {
      suppressClick = false;
      if (
        !event.isPrimary ||
        event.button !== 0 ||
        node.parentId === null ||
        !controller.snapshot().editable
      )
        return;
      button.setPointerCapture(event.pointerId);
      drag = {
        pointerId: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        id: node.id,
        element: button,
        moved: false,
      };
    });
    button.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const dx = event.clientX - drag.start.x;
      const dy = event.clientY - drag.start.y;
      if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
      button.classList.add("dragging");
      const scale = view.scale();
      button.style.translate = `${dx / scale}px ${dy / scale}px`;
      clearTarget();
      drag.target = dropTarget(event, node.id);
      if (drag.target)
        stage
          .querySelector(`[data-node-id="${CSS.escape(drag.target)}"]`)
          ?.classList.add("drop-target");
    });
    button.addEventListener("pointerup", (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const { moved, target } = drag;
      button.classList.remove("dragging");
      button.style.translate = "";
      clearTarget();
      drag = undefined;
      if (!moved) return;
      suppressClick = true;
      if (target) finishNode(map, node.id, target);
      else
        controller.announce(
          "Move cancelled: release a branch over another node.",
        );
    });
    button.addEventListener("pointercancel", cancel);
    button.addEventListener("lostpointercapture", () => {
      if (drag) cancel();
    });
    return button;
  }
  function toggleElement(item: PlacedNode, map: MindMap): HTMLElement {
    const { node } = item;
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "mind-map-toggle";
    toggle.dataset.toggleId = node.id;
    toggle.textContent = node.collapsed ? "+" : "−";
    toggle.setAttribute(
      "aria-label",
      `${node.collapsed ? "Expand" : "Collapse"} ${node.title}`,
    );
    toggle.setAttribute("aria-expanded", String(!node.collapsed));
    toggle.style.left = `${item.x + NODE_SIZE.width + 4}px`;
    toggle.style.top = `${item.y + NODE_SIZE.height / 2 - 14}px`;
    toggle.disabled = !controller.snapshot().editable;
    toggle.addEventListener("click", () =>
      controller.execute(
        {
          kind: "set-collapsed",
          mapId: map.id,
          id: node.id,
          collapsed: !node.collapsed,
        },
        `${node.collapsed ? "Expanded" : "Collapsed"} ${node.title}.`,
      ),
    );
    return toggle;
  }
  function drawBranches(edges: ReturnType<typeof layoutMap>["edges"]): void {
    svg.replaceChildren(
      ...edges.map(({ from, to }) => {
        const path = document.createElementNS(SVG, "path");
        const x1 = from.x + NODE_SIZE.width;
        const y1 = from.y + NODE_SIZE.height / 2;
        const x2 = to.x;
        const y2 = to.y + NODE_SIZE.height / 2;
        const mid = (x1 + x2) / 2;
        path.setAttribute(
          "d",
          `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`,
        );
        return path;
      }),
    );
  }

  return {
    render(snapshot: MindMapsSnapshot): void {
      const map = controller.map();
      if (drag && (!snapshot.editable || map?.id !== shownMapId)) cancel();
      if (drag) return;
      if (!map) {
        shownMapId = undefined;
        return;
      }
      view.adopt(map);
      shownMapId = map.id;
      const next = JSON.stringify([
        map.id,
        map.nodes,
        controller.selectedNodeId(),
        snapshot.editable,
      ]);
      if (next === key) return;
      key = next;
      const focused = root.ownerDocument.activeElement;
      const refocus =
        focused instanceof HTMLElement && stage.contains(focused)
          ? (focused.dataset.nodeId ?? focused.dataset.toggleId)
          : undefined;
      const layout = layoutMap(map);
      latestLayout = layout;
      stage.style.width = `${layout.width}px`;
      stage.style.height = `${layout.height}px`;
      svg.setAttribute("width", String(layout.width));
      svg.setAttribute("height", String(layout.height));
      drawBranches(layout.edges);
      stage.replaceChildren(
        svg,
        ...layout.nodes.flatMap((item) =>
          item.hasChildren
            ? [nodeElement(item, map), toggleElement(item, map)]
            : [nodeElement(item, map)],
        ),
      );
      if (refocus)
        stage
          .querySelector<HTMLElement>(
            `[data-node-id="${CSS.escape(refocus)}"], [data-toggle-id="${CSS.escape(refocus)}"]`,
          )
          ?.focus();
    },
    /** Pan so a node is in view, without saving the change. */
    reveal(id: string): void {
      const item = latestLayout?.nodes.find((entry) => entry.node.id === id);
      if (item) view.reveal(item);
    },
    cancel,
    dispose: cancel,
  };
}
