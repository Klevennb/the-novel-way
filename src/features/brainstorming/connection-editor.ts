import { describeConnection } from "./board-labels";
import {
  requiredElement,
  setEditable,
  type BoardController,
  type BoardPart,
  type IdeaBoardSnapshot,
} from "./board-controller";

/** Rebuild a select's options, keeping the chosen value while it exists. */
function fillSelect(
  select: HTMLSelectElement,
  options: { value: string; text: string }[],
  empty: string,
  preferred?: string,
): void {
  const previous = select.value || preferred;
  select.replaceChildren(
    ...(options.length
      ? options.map((item) => new Option(item.text, item.value))
      : [new Option(empty, "")]),
  );
  if (options.some((item) => item.value === previous))
    select.value = previous ?? "";
}

/**
 * Connections are made and edited with labeled selects instead of a drawn
 * gesture, so the same controls serve pointer, keyboard and list users.
 */
export function mountConnectionEditor(
  root: HTMLElement,
  controller: BoardController,
): BoardPart {
  root.innerHTML = `<h3>Connections</h3>
    <form data-new-connection><fieldset><legend>Connect two cards</legend>
    <label for="connection-source">From card</label><select id="connection-source"></select>
    <label for="connection-target">To card</label><select id="connection-target"></select>
    <label for="connection-label">Connection label (optional)</label><input id="connection-label">
    <button data-main>Connect cards</button></fieldset></form>
    <form data-edit-connection><fieldset><legend>Change a connection</legend>
    <label for="connection-choice">Connection</label><select id="connection-choice"></select>
    <label for="connection-edit-label">Label for this connection</label><input id="connection-edit-label">
    <button data-main>Save label</button><button type="button" data-discard-label>Discard label change</button><button type="button" data-remove-connection>Remove connection</button></fieldset></form>`;
  const source = requiredElement<HTMLSelectElement>(root, "#connection-source");
  const target = requiredElement<HTMLSelectElement>(root, "#connection-target");
  const label = requiredElement<HTMLInputElement>(root, "#connection-label");
  const choice = requiredElement<HTMLSelectElement>(root, "#connection-choice");
  const editLabel = requiredElement<HTMLInputElement>(
    root,
    "#connection-edit-label",
  );
  let newBookId: string | undefined;
  let edit: { bookId: string; connectionId: string } | undefined;
  const sameBook = (bookId: string | undefined) => {
    if (!bookId || bookId === controller.snapshot().bookId) return true;
    controller.announce(
      "This connection text belongs to another book. Download a recovery copy before continuing.",
    );
    return false;
  };

  label.addEventListener("input", () => {
    newBookId = label.value
      ? (newBookId ?? controller.snapshot().bookId)
      : undefined;
    controller.draftChanged();
  });
  editLabel.addEventListener("input", () => {
    if (!edit && choice.value)
      edit = {
        bookId: controller.snapshot().bookId,
        connectionId: choice.value,
      };
    controller.draftChanged();
  });
  choice.addEventListener("change", () => {
    if (edit) {
      controller.announce("Save or discard the label you were changing first.");
      choice.value = edit.connectionId;
      return;
    }
    render(controller.snapshot());
  });
  requiredElement(root, "[data-new-connection]").addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      if (!sameBook(newBookId)) return;
      const done = controller.execute(
        {
          kind: "create-connection",
          sourceId: source.value,
          targetId: target.value,
          label: label.value,
        },
        "Connected the cards.",
      );
      if (!done) return;
      label.value = "";
      newBookId = undefined;
      if (done.createdId) choice.value = done.createdId;
      controller.draftChanged();
    },
  );
  requiredElement(root, "[data-edit-connection]").addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      const id = edit?.connectionId ?? choice.value;
      if (!id || !sameBook(edit?.bookId)) return;
      if (
        controller.execute(
          { kind: "edit-connection", id, label: editLabel.value },
          "Saved the connection label.",
        )
      ) {
        edit = undefined;
        controller.draftChanged();
      }
    },
  );
  requiredElement(root, "[data-discard-label]").addEventListener(
    "click",
    () => {
      edit = undefined;
      controller.draftChanged();
      render(controller.snapshot());
      editLabel.focus();
    },
  );
  requiredElement(root, "[data-remove-connection]").addEventListener(
    "click",
    () => {
      if (!choice.value || edit) return;
      const id = choice.value;
      if (
        controller.execute(
          { kind: "remove-connection", id },
          "Removed the connection. It is in board trash.",
        )
      )
        root.ownerDocument
          .querySelector<HTMLElement>(
            `[data-restore-connection="${CSS.escape(id)}"]`,
          )
          ?.focus();
    },
  );

  function render(snapshot: IdeaBoardSnapshot): void {
    const { board } = snapshot;
    // Connections appear once two cards can be joined, or one exists; text
    // being typed keeps them in view even if a card goes meanwhile.
    const drafting = !!label.value || !!edit;
    root.hidden =
      board.cards.length < 2 && !board.connections.length && !drafting;
    requiredElement(root, "[data-edit-connection]").hidden =
      !board.connections.length && !edit;
    const cards = board.cards.map((card) => ({
      value: card.id,
      text: card.title,
    }));
    fillSelect(source, cards, "No cards yet", controller.selectedId());
    fillSelect(
      target,
      cards,
      "No cards yet",
      cards.find((card) => card.value !== source.value)?.value,
    );
    fillSelect(
      choice,
      board.connections.map((item) => ({
        value: item.id,
        text: describeConnection(board, item),
      })),
      "No connections yet",
      edit?.connectionId,
    );
    const chosen = board.connections.find((item) => item.id === choice.value);
    if (!edit) editLabel.value = chosen?.label ?? "";
    setEditable(root, snapshot.editable);
    const connectable = snapshot.editable && cards.length > 1;
    requiredElement<HTMLButtonElement>(
      root,
      "[data-new-connection] button",
    ).disabled = !connectable;
    for (const control of [
      requiredElement<HTMLButtonElement>(root, "[data-edit-connection] button"),
      editLabel,
    ])
      control.disabled = !snapshot.editable || !chosen;
    requiredElement<HTMLButtonElement>(root, "[data-discard-label]").disabled =
      !edit;
    requiredElement<HTMLButtonElement>(
      root,
      "[data-remove-connection]",
    ).disabled = !snapshot.editable || !chosen || !!edit;
  }
  return {
    render,
    hasUnsafeWork: () => !!label.value || !!edit,
    recoveryDraft: () => ({
      newConnection: label.value
        ? {
            bookId: newBookId,
            sourceId: source.value,
            targetId: target.value,
            label: label.value,
          }
        : undefined,
      editedLabel: edit && { ...edit, label: editLabel.value },
    }),
  };
}
