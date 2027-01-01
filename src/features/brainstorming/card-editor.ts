import { IDEA_CARD_KINDS, type IdeaCardKind } from "./idea-board";
import { chapterLabel, KIND_LABELS } from "./board-labels";
import {
  requiredElement,
  setEditable,
  type BoardController,
  type BoardPart,
  type IdeaBoardSnapshot,
} from "./board-controller";
import { mountCardPlacement } from "./card-placement";

const kindOptions = IDEA_CARD_KINDS.map(
  (kind) => `<option value="${kind}">${KIND_LABELS[kind]}</option>`,
).join("");
const isKind = (value: string): value is IdeaCardKind =>
  (IDEA_CARD_KINDS as readonly string[]).includes(value);

/**
 * The selected card's text, kind, chapter links and removal. An unsaved edit
 * stays bound to the card and book it was typed for; refreshes never
 * overwrite it and it is never applied to another card.
 */
export function mountCardEditor(
  root: HTMLElement,
  controller: BoardController,
): BoardPart {
  root.innerHTML = `<h3 id="selected-card-heading" tabindex="-1">Selected card</h3>
    <p data-none>Select a card on the board or in the list to edit it.</p>
    <p data-orphan role="alert"></p>
    <div data-editor>
    <form data-edit-card><label for="card-kind">Card type</label><select id="card-kind">${kindOptions}</select>
    <label for="card-title">Card title</label><input id="card-title" required>
    <label for="card-body">Card text</label><textarea id="card-body" rows="4"></textarea>
    <button data-main>Save card</button><button type="button" data-discard>Discard card changes</button></form>
    <div data-placement></div>
    <h4>Linked chapters</h4><ul data-links></ul>
    <label for="card-chapter">Chapter to link</label><select id="card-chapter"></select><button type="button" data-link>Link chapter</button>
    <p><button type="button" data-remove>Remove card</button></p></div>`;
  const kind = requiredElement<HTMLSelectElement>(root, "#card-kind");
  const title = requiredElement<HTMLInputElement>(root, "#card-title");
  const body = requiredElement<HTMLTextAreaElement>(root, "#card-body");
  const chapter = requiredElement<HTMLSelectElement>(root, "#card-chapter");
  const placement = mountCardPlacement(
    requiredElement(root, "[data-placement]"),
    controller,
  );
  let draft: { bookId: string; cardId: string } | undefined;
  const shownId = () => draft?.cardId ?? controller.selectedId();

  requiredElement(root, "[data-edit-card]").addEventListener("input", () => {
    const id = controller.selectedId();
    if (!draft && id)
      draft = { bookId: controller.snapshot().bookId, cardId: id };
    controller.draftChanged();
  });
  requiredElement(root, "[data-edit-card]").addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      if (!draft) return;
      if (draft.bookId !== controller.snapshot().bookId) {
        controller.announce(
          "These card changes belong to another book. Download a recovery copy before continuing.",
        );
        return;
      }
      if (!isKind(kind.value)) return;
      const done = controller.execute(
        {
          kind: "edit-card",
          id: draft.cardId,
          cardKind: kind.value,
          title: title.value,
          body: body.value,
        },
        `Saved card ${title.value.trim()}.`,
      );
      if (!done) return;
      draft = undefined;
      controller.draftChanged();
    },
  );
  requiredElement(root, "[data-discard]").addEventListener("click", () => {
    draft = undefined;
    controller.draftChanged();
    render(controller.snapshot());
    title.focus();
  });
  requiredElement(root, "[data-link]").addEventListener("click", () => {
    const id = controller.selectedId();
    if (!id || !chapter.value) return;
    const name = chapter.selectedOptions[0]?.textContent ?? "chapter";
    controller.execute(
      { kind: "link-chapter", cardId: id, chapterId: chapter.value },
      `Linked ${name}.`,
    );
  });
  requiredElement(root, "[data-remove]").addEventListener("click", () => {
    const id = controller.selectedId();
    if (!id || draft) return;
    const card = controller
      .snapshot()
      .board.cards.find((item) => item.id === id);
    if (
      controller.execute(
        { kind: "remove-card", id },
        `Removed ${card?.title ?? "card"}. It is in board trash with its connections.`,
      )
    )
      root.ownerDocument
        .querySelector<HTMLElement>(`[data-restore-card="${CSS.escape(id)}"]`)
        ?.focus();
  });

  let linksKey = "";
  function renderLinks(snapshot: IdeaBoardSnapshot, linked: string[]): void {
    const key = JSON.stringify([
      linked,
      snapshot.chapters,
      snapshot.removedChapters,
    ]);
    if (key !== linksKey) {
      linksKey = key;
      renderLinkList(snapshot, linked);
    }
    renderChapterChoices(snapshot, linked);
  }
  function renderLinkList(snapshot: IdeaBoardSnapshot, linked: string[]): void {
    const list = requiredElement<HTMLUListElement>(root, "[data-links]");
    list.replaceChildren();
    if (!linked.length) list.textContent = "No linked chapters.";
    for (const chapterId of linked) {
      const label = chapterLabel(
        chapterId,
        snapshot.chapters,
        snapshot.removedChapters,
      );
      const row = document.createElement("li");
      row.append(label.text, " ");
      const unlink = document.createElement("button");
      unlink.type = "button";
      unlink.textContent = `Unlink ${label.text}`;
      unlink.addEventListener("click", () => {
        const id = controller.selectedId();
        if (id)
          controller.execute(
            { kind: "unlink-chapter", cardId: id, chapterId },
            `Unlinked ${label.text}.`,
          );
      });
      row.append(unlink);
      list.append(row);
    }
  }
  function renderChapterChoices(
    snapshot: IdeaBoardSnapshot,
    linked: string[],
  ): void {
    const available = snapshot.chapters.filter(
      (item) => !linked.includes(item.id),
    );
    // Refreshes rebuild the options; keep the author's choice while valid.
    const chosen = chapter.value;
    chapter.replaceChildren(
      ...available.map((item) => new Option(item.title, item.id)),
    );
    if (available.some((item) => item.id === chosen)) chapter.value = chosen;
    if (!available.length)
      chapter.replaceChildren(
        new Option(
          snapshot.chapters.length
            ? "All chapters are linked"
            : "No chapters in the manuscript",
          "",
        ),
      );
  }

  function render(snapshot: IdeaBoardSnapshot): void {
    const id = shownId();
    const card = snapshot.board.cards.find((item) => item.id === id);
    const orphaned = !!draft && (!card || draft.bookId !== snapshot.bookId);
    requiredElement(root, "[data-none]").hidden = !!card || orphaned;
    requiredElement(root, "[data-editor]").hidden = !card && !orphaned;
    requiredElement(root, "[data-orphan]").textContent = orphaned
      ? "The card you were editing is no longer on the board. Restore it to save these changes, or download a recovery copy."
      : "";
    if (card && !draft) {
      kind.value = card.kind;
      title.value = card.title;
      body.value = card.body;
    }
    renderLinks(snapshot, card?.chapterIds ?? []);
    setEditable(root, snapshot.editable && !!card);
    placement.render(snapshot);
    for (const control of [kind, title, body])
      control.disabled = !snapshot.editable && !draft;
    requiredElement<HTMLButtonElement>(root, "[data-discard]").disabled =
      !draft;
    requiredElement<HTMLButtonElement>(root, "[data-remove]").disabled =
      !snapshot.editable || !card || !!draft;
    requiredElement<HTMLButtonElement>(root, "[data-link]").disabled =
      !snapshot.editable || !card || !chapter.value;
  }
  return {
    render,
    hasUnsafeWork: () => !!draft,
    recoveryDraft: () =>
      draft && {
        ...draft,
        kind: kind.value,
        title: title.value,
        body: body.value,
      },
  };
}
