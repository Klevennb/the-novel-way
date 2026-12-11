import { cardConnections, chapterLabel, KIND_LABELS } from "./board-labels";
import type { BoardController, IdeaBoardSnapshot } from "./board-controller";
import { requiredElement } from "./board-controller";

function line(label: string, text: string): HTMLParagraphElement {
  const paragraph = document.createElement("p");
  const name = document.createElement("span");
  name.className = "idea-list-label";
  name.textContent = `${label}: `;
  paragraph.append(name, text);
  return paragraph;
}

/**
 * The list presentation: cards in saved list order, with their text, chapter
 * links and connections described in words rather than lines.
 */
export function mountBoardList(root: HTMLElement, controller: BoardController) {
  root.innerHTML = `<ol class="idea-list" aria-label="Idea cards in list order"></ol>`;
  const list = requiredElement<HTMLOListElement>(root, "ol");
  let key = "";
  return {
    render(snapshot: IdeaBoardSnapshot): void {
      const { board } = snapshot;
      const next = JSON.stringify([
        board.cards,
        board.connections,
        snapshot.chapters,
        snapshot.removedChapters,
        controller.selectedId(),
      ]);
      if (next === key) return;
      key = next;
      const focused = root.ownerDocument.activeElement;
      const refocus =
        focused instanceof HTMLElement && list.contains(focused)
          ? focused.dataset.cardId
          : undefined;
      list.replaceChildren(
        ...board.cards.map((card) => {
          const row = document.createElement("li");
          const select = document.createElement("button");
          select.type = "button";
          select.dataset.cardId = card.id;
          select.textContent = `${KIND_LABELS[card.kind]}: ${card.title}`;
          if (controller.selectedId() === card.id)
            select.setAttribute("aria-current", "true");
          select.addEventListener("click", () => controller.select(card.id));
          const body = document.createElement("p");
          body.className = "idea-list-body";
          body.textContent = card.body || "No card text.";
          const chapters = card.chapterIds.map(
            (id) =>
              chapterLabel(id, snapshot.chapters, snapshot.removedChapters)
                .text,
          );
          const connections = cardConnections(board, card);
          row.append(
            select,
            body,
            line("Chapters", chapters.length ? chapters.join("; ") : "none"),
            line(
              "Connections",
              connections.length ? connections.join("; ") : "none",
            ),
          );
          return row;
        }),
      );
      if (refocus)
        list
          .querySelector<HTMLElement>(`[data-card-id="${CSS.escape(refocus)}"]`)
          ?.focus();
    },
  };
}
