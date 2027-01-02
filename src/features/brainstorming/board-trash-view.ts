import { describeConnection, KIND_LABELS } from "./board-labels";
import {
  requiredElement,
  type BoardController,
  type IdeaBoardSnapshot,
} from "./board-controller";

function restoreButton(
  text: string,
  attribute: string,
  id: string,
  editable: boolean,
  restore: () => void,
): HTMLLIElement {
  const row = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.setAttribute(attribute, id);
  button.disabled = !editable;
  button.addEventListener("click", restore);
  row.append(button);
  return row;
}

/** Removed cards and connections, kept until the author restores them. */
export function mountBoardTrash(
  root: HTMLElement,
  controller: BoardController,
) {
  root.innerHTML = `<h3>Board trash</h3><p>Removed cards keep their text, position, chapter links and connections.</p>
    <h4>Removed cards</h4><ul data-card-trash></ul><h4>Removed connections</h4><ul data-connection-trash></ul>`;
  let key = "";
  return {
    render(snapshot: IdeaBoardSnapshot): void {
      const { board, editable } = snapshot;
      // Board trash appears only while it holds a removed card or connection.
      root.hidden = !board.cardTrash.length && !board.connectionTrash.length;
      const next = JSON.stringify([
        board.cardTrash,
        board.connectionTrash,
        board.cards.map((card) => card.title),
        editable,
      ]);
      if (next === key) return;
      key = next;
      const focused = root.ownerDocument.activeElement;
      const refocus =
        focused instanceof HTMLElement && root.contains(focused)
          ? [...focused.attributes].find((item) =>
              item.name.startsWith("data-restore"),
            )
          : undefined;
      const cards = requiredElement<HTMLUListElement>(
        root,
        "[data-card-trash]",
      );
      cards.replaceChildren(
        ...board.cardTrash.map(({ card }) =>
          restoreButton(
            `Restore ${KIND_LABELS[card.kind].toLowerCase()} card ${card.title}`,
            "data-restore-card",
            card.id,
            editable,
            () => {
              if (
                controller.execute(
                  { kind: "restore-card", id: card.id },
                  `Restored ${card.title}.`,
                )
              )
                controller.focusCard(card.id);
            },
          ),
        ),
      );
      if (!board.cardTrash.length) cards.textContent = "No removed cards.";
      const connections = requiredElement<HTMLUListElement>(
        root,
        "[data-connection-trash]",
      );
      connections.replaceChildren(
        ...board.connectionTrash.map(({ connection, reason }) =>
          restoreButton(
            `Restore connection ${describeConnection(board, connection)}${reason === "endpoint-removed" ? " (returns with its card)" : ""}`,
            "data-restore-connection",
            connection.id,
            editable,
            () => {
              controller.execute(
                { kind: "restore-connection", id: connection.id },
                "Restored the connection.",
              );
            },
          ),
        ),
      );
      if (!board.connectionTrash.length)
        connections.textContent = "No removed connections.";
      if (refocus)
        root
          .querySelector<HTMLElement>(
            `[${refocus.name}="${CSS.escape(refocus.value)}"]`,
          )
          ?.focus();
    },
  };
}
