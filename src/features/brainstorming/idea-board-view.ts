import type { IdeaBoardCommand } from "./board-commands";
import {
  requiredElement,
  type BoardController,
  type IdeaBoardPorts,
  type IdeaBoardSnapshot,
} from "./board-controller";
import { mountBoardList } from "./board-list";
import { mountBoardSurface } from "./board-surface";
import { mountBoardTrash } from "./board-trash-view";
import { mountCardEditor } from "./card-editor";
import { mountConnectionEditor } from "./connection-editor";
import { mountNewCardForm } from "./new-card-form";

export interface IdeaBoardView {
  render(): void;
  hasUnsafeWork(): boolean;
  /** Unsubmitted board text, tagged with the book and card it belongs to. */
  recoveryDraft(): unknown;
  dispose(): void;
}

const STATUS = {
  saved: "Board saved",
  unsaved: "Board changes not saved yet",
  saving: "Saving board…",
  failed: "Board save failed",
} as const;

/**
 * The idea board on the Planning page of the writing workspace. It reads the session through
 * injected ports and sends validated commands; it never touches storage. A
 * rendering failure is contained here so manuscript and recovery controls
 * stay usable.
 */
export function mountIdeaBoardView(
  root: HTMLElement,
  ports: IdeaBoardPorts,
): IdeaBoardView {
  root.innerHTML = `<div data-board><h2 id="idea-board-heading" tabindex="-1">Idea board</h2>
    <p data-ownership></p>
    <p><span data-save-status></span> <button type="button" data-retry hidden>Retry saving board</button></p><p data-save-error></p>
    <p data-board-error role="alert"></p><p class="visually-hidden" aria-live="polite" data-announce></p>
    <div role="group" aria-label="Board presentation"><button type="button" data-view="board" aria-pressed="true">Board view</button><button type="button" data-view="list" aria-pressed="false">List view</button></div>
    <p data-empty></p><div data-board-presentation></div><div data-list-presentation hidden></div>
    <div class="idea-board-panels"><div data-new-card></div><section data-card-editor aria-labelledby="selected-card-heading"></section><section data-connections></section><section data-trash></section></div></div>
    <div data-board-fallback hidden><h2>The idea board could not be displayed</h2><p>Your saved board is unchanged and your writing remains available. Download a recovery copy, then retry.</p><button type="button" data-board-retry>Retry idea board</button></div>`;
  const element = <T extends HTMLElement>(selector: string) =>
    requiredElement<T>(root, selector);
  let current: IdeaBoardSnapshot = ports.read();
  let selected: string | undefined;
  let view: "board" | "list" = "board";
  const say = (target: string, message: string) => {
    element(target).textContent = message;
  };
  const controller: BoardController = {
    snapshot: () => current,
    selectedId: () => selected,
    select(id, focus = false) {
      if (editor.hasUnsafeWork() && id !== selected) {
        say(
          "[data-board-error]",
          "Save or discard your changes to the selected card first.",
        );
        return false;
      }
      selected = id;
      render();
      surface.reveal(id);
      if (focus) controller.focusCard(id);
      return true;
    },
    execute(command: IdeaBoardCommand, announcement: string) {
      try {
        if (!ports.read().editable)
          throw new Error(
            "Read-only. Take editing control to change the idea board; your entered text is retained.",
          );
        const result = ports.run(command);
        say("[data-board-error]", "");
        say("[data-announce]", announcement);
        ports.scheduleSave();
        return result;
      } catch (error) {
        say(
          "[data-board-error]",
          error instanceof Error
            ? error.message
            : "The board change failed. Your board is unchanged.",
        );
        return undefined;
      }
    },
    announce: (message) => say("[data-announce]", message),
    focusCard(id) {
      const presentation =
        view === "board"
          ? "[data-board-presentation]"
          : "[data-list-presentation]";
      element(presentation)
        .querySelector<HTMLElement>(`[data-card-id="${CSS.escape(id)}"]`)
        ?.focus();
    },
    draftChanged: () => ports.draftChanged(),
  };
  const surface = mountBoardSurface(
    element("[data-board-presentation]"),
    controller,
  );
  const list = mountBoardList(element("[data-list-presentation]"), controller);
  const newCard = mountNewCardForm(element("[data-new-card]"), controller);
  const editor = mountCardEditor(element("[data-card-editor]"), controller);
  const connections = mountConnectionEditor(
    element("[data-connections]"),
    controller,
  );
  const trash = mountBoardTrash(element("[data-trash]"), controller);
  const drafts = [newCard, editor, connections];

  function renderParts(): void {
    current = ports.read();
    const { board, editable, status, error } = current;
    if (
      selected &&
      !board.cards.some((card) => card.id === selected) &&
      !editor.hasUnsafeWork()
    )
      selected = undefined;
    say(
      "[data-ownership]",
      editable
        ? ""
        : "Read-only. Take editing control to change the idea board.",
    );
    say("[data-save-status]", STATUS[status]);
    element("[data-retry]").hidden = status !== "failed" || !editable;
    say(
      "[data-save-error]",
      status === "failed" && error
        ? `${error} Your board changes are kept.`
        : "",
    );
    say(
      "[data-empty]",
      board.cards.length
        ? ""
        : "No idea cards yet. Add a character, place, scene or loose idea to start your board.",
    );
    for (const button of root.querySelectorAll<HTMLButtonElement>(
      "[data-view]",
    ))
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    element("[data-board-presentation]").hidden = view !== "board";
    element("[data-list-presentation]").hidden = view !== "list";
    for (const part of [surface, list, newCard, editor, connections, trash])
      part.render(current);
  }
  function render(): void {
    try {
      renderParts();
      element("[data-board]").hidden = false;
      element("[data-board-fallback]").hidden = true;
    } catch (error) {
      surface.cancel();
      console.error(
        "Idea board failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      element("[data-board]").hidden = true;
      element("[data-board-fallback]").hidden = false;
    }
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-view]"))
    button.addEventListener("click", () => {
      view = button.dataset.view === "list" ? "list" : "board";
      render();
      if (selected) controller.focusCard(selected);
    });
  element("[data-retry]").addEventListener("click", () => ports.retry());
  element("[data-board-retry]").addEventListener("click", render);
  render();
  return {
    render,
    hasUnsafeWork: () => drafts.some((part) => part.hasUnsafeWork()),
    recoveryDraft: () => ({
      bookId: current.bookId,
      newCard: newCard.recoveryDraft(),
      cardEdit: editor.recoveryDraft(),
      connections: connections.recoveryDraft(),
    }),
    dispose: () => surface.dispose(),
  };
}
