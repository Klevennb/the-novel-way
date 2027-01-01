import { BOARD_EXTENT } from "./idea-board";
import {
  requiredElement,
  type BoardController,
  type IdeaBoardSnapshot,
} from "./board-controller";

/** Board units moved by one step button press. */
export const MOVE_STEP = 20;
const STEPS = {
  left: { x: -MOVE_STEP, y: 0, label: "Move card left" },
  right: { x: MOVE_STEP, y: 0, label: "Move card right" },
  up: { x: 0, y: -MOVE_STEP, label: "Move card up" },
  down: { x: 0, y: MOVE_STEP, label: "Move card down" },
} as const;

/**
 * Keyboard equivalents of dragging: exact coordinates, step moves and list
 * order. Every control is an ordinary button or number field.
 */
export function mountCardPlacement(
  root: HTMLElement,
  controller: BoardController,
) {
  const stepButtons = Object.entries(STEPS)
    .map(
      ([direction, step]) =>
        `<button type="button" data-step="${direction}">${step.label}</button>`,
    )
    .join("");
  root.innerHTML = `<form data-position><fieldset><legend>Position on the board</legend>
    <label for="card-x">Horizontal position</label><input id="card-x" type="number" min="0" max="${BOARD_EXTENT.width}" step="1" required>
    <label for="card-y">Vertical position</label><input id="card-y" type="number" min="0" max="${BOARD_EXTENT.height}" step="1" required>
    <button data-main>Move to position</button>
    <div role="group" aria-label="Move card in steps">${stepButtons}</div></fieldset></form>
    <div role="group" aria-label="List order"><button type="button" data-order="up">Move earlier in list</button><button type="button" data-order="down">Move later in list</button></div>`;
  const x = requiredElement<HTMLInputElement>(root, "#card-x");
  const y = requiredElement<HTMLInputElement>(root, "#card-y");
  let editing = false;
  let shownId: string | undefined;
  const selected = () => {
    const id = controller.selectedId();
    return controller.snapshot().board.cards.find((card) => card.id === id);
  };
  const move = (position: { x: number; y: number }) => {
    const card = selected();
    if (!card) return;
    editing = false;
    controller.execute(
      { kind: "move-card", id: card.id, position },
      `Moved ${card.title} to ${Math.round(position.x)}, ${Math.round(position.y)}.`,
    );
  };
  for (const input of [x, y])
    input.addEventListener("input", () => {
      editing = true;
    });
  requiredElement(root, "[data-position]").addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      move({ x: x.valueAsNumber, y: y.valueAsNumber });
    },
  );
  for (const [direction, step] of Object.entries(STEPS))
    requiredElement(root, `[data-step="${direction}"]`).addEventListener(
      "click",
      () => {
        const card = selected();
        if (card)
          move({ x: card.position.x + step.x, y: card.position.y + step.y });
      },
    );
  for (const direction of ["up", "down"] as const)
    requiredElement(root, `[data-order="${direction}"]`).addEventListener(
      "click",
      () => {
        const card = selected();
        if (card)
          controller.execute(
            { kind: "reorder-card", id: card.id, direction },
            `Moved ${card.title} ${direction === "up" ? "earlier" : "later"} in the list.`,
          );
      },
    );
  return {
    render(snapshot: IdeaBoardSnapshot): void {
      const card = selected();
      if (card?.id !== shownId) editing = false;
      shownId = card?.id;
      if (card && !editing) {
        x.value = String(card.position.x);
        y.value = String(card.position.y);
      }
      const index = snapshot.board.cards.findIndex(
        (item) => item.id === card?.id,
      );
      const last = snapshot.board.cards.length - 1;
      requiredElement<HTMLButtonElement>(root, '[data-order="up"]').disabled ||=
        index <= 0;
      requiredElement<HTMLButtonElement>(
        root,
        '[data-order="down"]',
      ).disabled ||= index === last;
    },
  };
}
