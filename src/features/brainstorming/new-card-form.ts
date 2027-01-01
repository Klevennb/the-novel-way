import { IDEA_CARD_KINDS, type IdeaCardKind } from "./idea-board";
import { KIND_LABELS } from "./board-labels";
import {
  requiredElement,
  setEditable,
  type BoardController,
  type BoardPart,
  type IdeaBoardSnapshot,
} from "./board-controller";

const isKind = (value: string): value is IdeaCardKind =>
  (IDEA_CARD_KINDS as readonly string[]).includes(value);

/** Typed text stays until the card is created; failures keep it. */
export function mountNewCardForm(
  root: HTMLElement,
  controller: BoardController,
): BoardPart {
  const options = IDEA_CARD_KINDS.map(
    (kind) => `<option value="${kind}">${KIND_LABELS[kind]}</option>`,
  ).join("");
  root.innerHTML = `<form data-new-card><fieldset><legend>Add a card</legend>
    <label for="new-card-kind">New card type</label><select id="new-card-kind">${options}</select>
    <label for="new-card-title">New card title</label><input id="new-card-title" required>
    <label for="new-card-body">New card text</label><textarea id="new-card-body" rows="3"></textarea>
    <button data-main>Add card</button></fieldset></form>`;
  const kind = requiredElement<HTMLSelectElement>(root, "#new-card-kind");
  const title = requiredElement<HTMLInputElement>(root, "#new-card-title");
  const body = requiredElement<HTMLTextAreaElement>(root, "#new-card-body");
  let bookId: string | undefined;
  const dirty = () => !!title.value || !!body.value;
  requiredElement(root, "form").addEventListener("input", () => {
    bookId = dirty() ? (bookId ?? controller.snapshot().bookId) : undefined;
    controller.draftChanged();
  });
  requiredElement(root, "form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (bookId && bookId !== controller.snapshot().bookId) {
      controller.announce(
        "This card text belongs to another book. Download a recovery copy before continuing.",
      );
      return;
    }
    if (!isKind(kind.value)) return;
    const done = controller.execute(
      {
        kind: "create-card",
        cardKind: kind.value,
        title: title.value,
        body: body.value,
      },
      `Added ${KIND_LABELS[kind.value].toLowerCase()} card ${title.value.trim()}.`,
    );
    if (!done?.createdId) return;
    title.value = body.value = "";
    bookId = undefined;
    controller.draftChanged();
    controller.select(done.createdId);
    controller.focusCard(done.createdId);
  });
  return {
    render: (snapshot: IdeaBoardSnapshot) => {
      setEditable(root, snapshot.editable);
      // Typed text stays selectable and copyable while read-only.
      title.disabled = body.disabled = !snapshot.editable && !dirty();
    },
    hasUnsafeWork: dirty,
    recoveryDraft: () =>
      dirty()
        ? { bookId, kind: kind.value, title: title.value, body: body.value }
        : undefined,
  };
}
