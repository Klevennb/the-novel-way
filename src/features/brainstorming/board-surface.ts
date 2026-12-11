import {
  BOARD_EXTENT,
  type BoardPosition,
  type IdeaBoard,
  type IdeaCard,
} from "./idea-board";
import { clampPosition } from "./board-commands";
import { KIND_LABELS } from "./board-labels";
import type { BoardController, IdeaBoardSnapshot } from "./board-controller";
import { requiredElement } from "./board-controller";

/** Rendered card size in board units; presentation only, never persisted. */
export const CARD_SIZE = { width: 180, height: 96 } as const;
/** Pointer travel, in pixels, before a press becomes a drag. */
const DRAG_THRESHOLD = 4;
const SVG = "http://www.w3.org/2000/svg";
const EXCERPT = 90;

interface Drag {
  id: string;
  pointerId: number;
  start: { x: number; y: number };
  origin: BoardPosition;
  preview: BoardPosition;
  element: HTMLElement;
  moved: boolean;
}

function drawLines(
  svg: SVGSVGElement,
  board: IdeaBoard,
  override?: { id: string; position: BoardPosition },
): void {
  const centre = (id: string) => {
    const card = board.cards.find((item) => item.id === id);
    const position = override?.id === id ? override.position : card?.position;
    return position
      ? {
          x: position.x + CARD_SIZE.width / 2,
          y: position.y + CARD_SIZE.height / 2,
        }
      : undefined;
  };
  svg.replaceChildren();
  for (const connection of board.connections) {
    const from = centre(connection.sourceId);
    const to = centre(connection.targetId);
    if (!from || !to) continue;
    const line = document.createElementNS(SVG, "line");
    line.setAttribute("x1", String(from.x));
    line.setAttribute("y1", String(from.y));
    line.setAttribute("x2", String(to.x));
    line.setAttribute("y2", String(to.y));
    line.setAttribute("marker-end", "url(#idea-arrow)");
    svg.append(line);
    if (!connection.label) continue;
    const text = document.createElementNS(SVG, "text");
    text.setAttribute("x", String((from.x + to.x) / 2));
    text.setAttribute("y", String((from.y + to.y) / 2 - 6));
    text.textContent = connection.label;
    svg.append(text);
  }
  const marker = document.createElementNS(SVG, "marker");
  marker.id = "idea-arrow";
  for (const [name, value] of Object.entries({
    viewBox: "0 0 10 10",
    refX: "10",
    refY: "5",
    markerWidth: "8",
    markerHeight: "8",
    orient: "auto-start-reverse",
  }))
    marker.setAttribute(name, value);
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", "M 0 0 L 10 5 L 0 10 z");
  marker.append(path);
  const defs = document.createElementNS(SVG, "defs");
  defs.append(marker);
  svg.prepend(defs);
}

/**
 * The spatial board: absolutely placed card buttons over SVG connection lines.
 * Drag previews stay local; one validated move is saved when the pointer is
 * released. Escape, pointer cancellation and lost capture restore the card.
 */
export function mountBoardSurface(
  root: HTMLElement,
  controller: BoardController,
) {
  root.innerHTML = `<p class="idea-board-hint">Drag a card to move it. Press Escape while dragging to cancel. The position controls under Selected card move cards by keyboard, and List view describes every connection in text.</p>
    <div class="idea-board-scroll"><div class="idea-board-surface"><svg aria-hidden="true" focusable="false"></svg></div></div>`;
  const surface = requiredElement<HTMLElement>(root, ".idea-board-surface");
  const svg = requiredElement<SVGSVGElement>(root, "svg");
  for (const target of [surface, svg]) {
    target.style.width = `${BOARD_EXTENT.width + CARD_SIZE.width}px`;
    target.style.height = `${BOARD_EXTENT.height + CARD_SIZE.height}px`;
  }
  let drag: Drag | undefined;
  let suppressClick = false;
  let key = "";
  let latest: IdeaBoard | undefined;
  const place = (element: HTMLElement, position: BoardPosition) => {
    element.style.left = `${position.x}px`;
    element.style.top = `${position.y}px`;
  };
  const cancel = () => {
    if (!drag) return;
    place(drag.element, drag.origin);
    drag.element.classList.remove("dragging");
    if (latest) drawLines(svg, latest);
    if (drag.moved) controller.announce("Move cancelled.");
    drag = undefined;
  };
  const finish = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { id, moved, preview, element } = drag;
    element.classList.remove("dragging");
    drag = undefined;
    if (!moved) return;
    suppressClick = true;
    const title = latest?.cards.find((card) => card.id === id)?.title ?? "card";
    controller.execute(
      { kind: "move-card", id, position: preview },
      `Moved ${title} to ${preview.x}, ${preview.y}.`,
    );
  };

  function cardElement(card: IdeaCard): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `idea-card idea-card-${card.kind}`;
    button.dataset.cardId = card.id;
    if (controller.selectedId() === card.id)
      button.setAttribute("aria-current", "true");
    const kind = document.createElement("span");
    kind.className = "idea-card-kind";
    kind.textContent = KIND_LABELS[card.kind];
    const title = document.createElement("strong");
    title.textContent = card.title;
    const body = document.createElement("span");
    body.className = "idea-card-body";
    body.textContent =
      card.body.length > EXCERPT
        ? `${card.body.slice(0, EXCERPT)}…`
        : card.body;
    button.append(kind, " ", title, " ", body);
    place(button, card.position);
    button.addEventListener("click", () => {
      if (suppressClick) suppressClick = false;
      else controller.select(card.id);
    });
    button.addEventListener("pointerdown", (event) => {
      // The card may be rebuilt before a click follows a drag; start fresh.
      suppressClick = false;
      if (
        !event.isPrimary ||
        event.button !== 0 ||
        !controller.snapshot().editable
      )
        return;
      button.setPointerCapture(event.pointerId);
      drag = {
        id: card.id,
        pointerId: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        origin: card.position,
        preview: card.position,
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
      drag.preview = clampPosition({
        x: drag.origin.x + dx,
        y: drag.origin.y + dy,
      });
      place(button, drag.preview);
      if (latest)
        drawLines(svg, latest, { id: card.id, position: drag.preview });
    });
    button.addEventListener("pointerup", finish);
    button.addEventListener("pointercancel", cancel);
    button.addEventListener("lostpointercapture", cancel);
    button.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && drag) {
        event.preventDefault();
        cancel();
      }
    });
    return button;
  }

  return {
    render(snapshot: IdeaBoardSnapshot): void {
      if (
        drag &&
        (!snapshot.editable ||
          !snapshot.board.cards.some((card) => card.id === drag?.id))
      )
        cancel();
      latest = snapshot.board;
      if (drag) return;
      const next = JSON.stringify([
        snapshot.board.cards,
        snapshot.board.connections,
        controller.selectedId(),
      ]);
      if (next === key) return;
      key = next;
      const focused = root.ownerDocument.activeElement;
      const refocus =
        focused instanceof HTMLElement && surface.contains(focused)
          ? focused.dataset.cardId
          : undefined;
      surface.replaceChildren(svg, ...snapshot.board.cards.map(cardElement));
      drawLines(svg, snapshot.board);
      if (refocus)
        surface
          .querySelector<HTMLElement>(`[data-card-id="${CSS.escape(refocus)}"]`)
          ?.focus();
    },
    reveal(id: string): void {
      surface
        .querySelector<HTMLElement>(`[data-card-id="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
    cancel,
    dispose: cancel,
  };
}
