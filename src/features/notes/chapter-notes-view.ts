import type { AttachableAnchor, BookNote } from "./passage-notes";
import {
  attachedContent,
  noteLabel,
  passageAttachmentMarkup,
  renderPassageAttachment,
} from "./passage-attachment-view";

interface NotesState {
  notes: BookNote[];
  editable: boolean;
  status: "saved" | "unsaved" | "saving" | "failed";
  canUndo: boolean;
  /** The chapter has a picture a note could be attached to. */
  hasPictures: boolean;
}
export interface ChapterNotesPorts {
  read(): NotesState;
  add(): string | undefined;
  /** Attach a new note to the editor's selected text; undefined if none. */
  addPassage(): string | undefined;
  /** Reattach to the selected text; false when nothing was attached. */
  reattach(id: string): boolean;
  /** Attach a new note to the selected picture; undefined if none. */
  addPicture(): string | undefined;
  /** Reattach to the selected picture; false when nothing was attached. */
  reattachPicture(id: string): boolean;
  reveal(anchor: AttachableAnchor): void;
  edit(id: string, title: string, body: string): void;
  remove(id: string): void;
  undo(): string | undefined;
  scheduleSave(): void;
  draftChanged?(): void;
}

export function mountChapterNotesView(
  root: HTMLElement,
  ports: ChapterNotesPorts,
) {
  root.innerHTML = `<h2>Private chapter notes</h2><p>Author-only material. Notes do not appear in the manuscript or its word count.</p><p data-empty>No chapter notes yet.</p><button data-add>Add chapter note</button><button data-add-passage>Add note to selected passage</button><button data-add-picture>Add note to selected picture</button><p class="help">To attach a note to a passage or picture, select chapter text or a picture first.</p><p data-guidance aria-live="polite"></p><div data-undo-area><button data-undo>Undo last note removal</button><p class="help">Removal can be undone until this page closes.</p></div><p data-save></p><p data-error role="alert"></p><div data-fields><label for="chapter-notes-list">Chapter notes</label><select id="chapter-notes-list"></select>${passageAttachmentMarkup}<label for="note-title">Note title (optional)</label><input id="note-title" type="text"><label for="note-body">Note text</label><textarea id="note-body"></textarea><button data-remove>Remove note</button></div>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing notes control: ${selector}`);
    return found;
  }
  const list = element<HTMLSelectElement>("select");
  const title = element<HTMLInputElement>("input");
  const body = element<HTMLTextAreaElement>("textarea");
  const add = element<HTMLButtonElement>("[data-add]");
  const addPassage = element<HTMLButtonElement>("[data-add-passage]");
  const addPicture = element<HTMLButtonElement>("[data-add-picture]");
  const reattach = element<HTMLButtonElement>("[data-reattach]");
  const reattachPicture = element<HTMLButtonElement>("[data-reattach-picture]");
  const guidance = element("[data-guidance]");
  const noSelection =
    "Select chapter text in the editor first, then choose this action again.";
  const noPicture =
    "Select a picture in the editor or in Pictures in this chapter first, then choose this action again.";
  const attachedMessage = "Note attached to the selected passage.";
  const pictureMessage = "Note attached to the selected picture.";
  const undo = element<HTMLButtonElement>("[data-undo]");
  const remove = element<HTMLButtonElement>("[data-remove]");
  let selected: string | undefined;
  let commandError = "";
  /**
   * Move focus into the panel without scrolling the page first. Beside the
   * text the panel scrolls on its own, so the passage stays where it is; in
   * one column the page scrolls only as far as the field.
   */
  const focusInPlace = (field: HTMLElement) => {
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: "nearest" });
  };
  /** The note and attachment state an attachment message describes. */
  let guidanceFor = "";
  const attachmentKey = (notes: BookNote[]) =>
    `${selected ?? ""}/${notes.find((note) => note.id === selected)?.anchor.kind ?? ""}`;
  const announce = (message: string) => {
    guidance.textContent = message;
    guidanceFor = attachmentKey(ports.read().notes);
  };
  let rawDraft:
    { id: string; chapterId?: string; title: string; body: string } | undefined;
  const render = () => {
    const state = ports.read();
    if (rawDraft) selected = rawDraft.id;
    else if (!state.notes.some((note) => note.id === selected))
      selected = state.notes[0]?.id;
    list.replaceChildren(
      ...state.notes.map((note) => {
        const option = document.createElement("option");
        option.value = note.id;
        option.textContent = noteLabel(note);
        return option;
      }),
    );
    list.value = selected ?? "";
    list.disabled = !!rawDraft;
    const note = state.notes.find((item) => item.id === selected);
    if (attachmentKey(state.notes) !== guidanceFor) guidance.textContent = "";
    const displayed = rawDraft ?? note;
    element("[data-empty]").hidden = !!displayed;
    element("[data-fields]").hidden = !displayed;
    if (title.value !== (displayed?.title ?? ""))
      title.value = displayed?.title ?? "";
    if (body.value !== (displayed?.body ?? ""))
      body.value = displayed?.body ?? "";
    title.readOnly = body.readOnly = !state.editable;
    add.disabled =
      addPassage.disabled =
      addPicture.disabled =
      remove.disabled =
        !state.editable || !!rawDraft;
    renderPassageAttachment(root, note, state.editable && !rawDraft);
    undo.disabled = !state.editable || !state.canUndo || !!rawDraft;
    // Tools that cannot apply yet stay out of the way until they can.
    element("[data-undo-area]").hidden = !state.canUndo;
    addPicture.hidden = !state.hasPictures;
    element("[data-save]").textContent = rawDraft
      ? "These note edits were not accepted. Your entered text is retained for recovery."
      : {
          saved: "Notes saved.",
          unsaved: "Notes have unsaved changes.",
          saving: "Saving notes…",
          failed:
            "Notes are not saved. Your draft is retained; use Retry save or download a recovery copy.",
        }[state.status];
    const alert = element("[data-error]");
    if (alert.textContent !== commandError) alert.textContent = commandError;
  };
  const run = (command: () => void) => {
    try {
      commandError = "";
      command();
      ports.draftChanged?.();
      ports.scheduleSave();
    } catch (error) {
      console.error(
        "Chapter note command failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      // Rejected text already has a visible note status and a save-bar announcement.
      commandError = rawDraft
        ? ""
        : "Could not change this note. Your entered text is still available; download a recovery copy before reopening.";
      render();
      ports.draftChanged?.();
    }
  };
  add.addEventListener("click", () =>
    run(() => {
      selected = ports.add() ?? selected;
      render();
      focusInPlace(title);
    }),
  );
  addPassage.addEventListener("click", () =>
    run(() => {
      const id = ports.addPassage();
      if (!id) return announce(noSelection);
      selected = id;
      announce(attachedMessage);
      render();
      focusInPlace(title);
    }),
  );
  addPicture.addEventListener("click", () =>
    run(() => {
      const id = ports.addPicture();
      if (!id) return announce(noPicture);
      selected = id;
      announce(pictureMessage);
      render();
      focusInPlace(title);
    }),
  );
  reattach.addEventListener("click", () =>
    run(() => {
      if (!selected) return;
      announce(ports.reattach(selected) ? attachedMessage : noSelection);
      render();
    }),
  );
  reattachPicture.addEventListener("click", () =>
    run(() => {
      if (!selected) return;
      announce(ports.reattachPicture(selected) ? pictureMessage : noPicture);
      render();
    }),
  );
  element("[data-reveal]").addEventListener("click", () => {
    try {
      const anchor = attachedContent(
        ports.read().notes.find((note) => note.id === selected),
      );
      if (anchor) ports.reveal(anchor);
    } catch (error) {
      console.error(
        "Attachment navigation failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      announce(
        "The attached content could not be shown. Your note is unchanged.",
      );
    }
  });
  undo.addEventListener("click", () =>
    run(() => {
      selected = ports.undo() ?? selected;
      render();
      focusInPlace(title);
    }),
  );
  remove.addEventListener("click", () =>
    run(() => {
      if (selected) ports.remove(selected);
      render();
      (ports.read().notes.length ? list : add).focus();
    }),
  );
  list.addEventListener("change", () => {
    selected = list.value;
    render();
  });
  const edit = () =>
    run(() => {
      if (!selected) return;
      const draft = {
        id: selected,
        chapterId:
          rawDraft?.chapterId ??
          ports.read().notes.find((note) => note.id === selected)?.chapterId,
        title: title.value,
        body: body.value,
      };
      // An accepted edit renders synchronously. Only a rejection needs recovery.
      try {
        ports.edit(selected, draft.title, draft.body);
        rawDraft = undefined;
      } catch (error) {
        rawDraft = draft;
        throw error;
      }
      render();
    });
  title.addEventListener("input", edit);
  body.addEventListener("input", edit);
  render();
  /** Show a note; `focus` also moves focus to its text. */
  const open = (id: string, focus: boolean) => {
    if (rawDraft || !ports.read().notes.some((note) => note.id === id)) return;
    selected = id;
    render();
    if (focus) focusInPlace(body);
  };
  return {
    render,
    open,
    hasUnsafeWork: () => !!rawDraft,
    recoveryDraft: () => structuredClone(rawDraft),
  };
}
