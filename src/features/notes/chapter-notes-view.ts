import type { ChapterNote } from "./chapter-notes";

interface NotesState {
  notes: ChapterNote[];
  editable: boolean;
  status: "saved" | "unsaved" | "saving" | "failed";
  error?: string;
  canUndo: boolean;
}
export interface ChapterNotesPorts {
  read(): NotesState;
  add(): string | undefined;
  edit(id: string, title: string, body: string): void;
  remove(id: string): void;
  undo(): string | undefined;
  scheduleSave(): void;
}

export function mountChapterNotesView(
  root: HTMLElement,
  ports: ChapterNotesPorts,
) {
  root.innerHTML = `<h2>Private chapter notes</h2><p>Author-only material. Notes do not appear in the manuscript or its word count.</p><p data-empty>No chapter notes yet.</p><button data-add>Add chapter note</button><button data-undo>Undo last note removal</button><p class="help">Removal can be undone until this page closes.</p><p data-save aria-live="polite"></p><p data-error role="alert"></p><div data-fields><label for="chapter-notes-list">Chapter notes</label><select id="chapter-notes-list"></select><label for="note-title">Note title (optional)</label><input id="note-title" type="text"><label for="note-body">Note text</label><textarea id="note-body"></textarea><button data-remove>Remove note</button></div>`;
  function element<T extends HTMLElement>(selector: string): T {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing notes control: ${selector}`);
    return found;
  }
  const list = element<HTMLSelectElement>("select");
  const title = element<HTMLInputElement>("input");
  const body = element<HTMLTextAreaElement>("textarea");
  const add = element<HTMLButtonElement>("[data-add]");
  const undo = element<HTMLButtonElement>("[data-undo]");
  const remove = element<HTMLButtonElement>("[data-remove]");
  let selected: string | undefined;
  let commandError = "";
  const render = () => {
    const state = ports.read();
    if (!state.notes.some((note) => note.id === selected))
      selected = state.notes[0]?.id;
    list.replaceChildren(
      ...state.notes.map((note) => {
        const option = document.createElement("option");
        option.value = note.id;
        option.textContent = note.title || "Untitled note";
        return option;
      }),
    );
    list.value = selected ?? "";
    const note = state.notes.find((item) => item.id === selected);
    element("[data-empty]").hidden = !!note;
    element("[data-fields]").hidden = !note;
    if (title.value !== (note?.title ?? "")) title.value = note?.title ?? "";
    if (body.value !== (note?.body ?? "")) body.value = note?.body ?? "";
    title.readOnly = body.readOnly = !state.editable;
    add.disabled = remove.disabled = !state.editable;
    undo.disabled = !state.editable || !state.canUndo;
    element("[data-save]").textContent = {
      saved: "Notes saved.",
      unsaved: "Notes have unsaved changes.",
      saving: "Saving notes…",
      failed:
        "Notes are not saved. Your draft is retained; use Retry save or download a recovery copy.",
    }[state.status];
    element("[data-error]").textContent = commandError || state.error || "";
  };
  const run = (command: () => void) => {
    try {
      commandError = "";
      command();
      ports.scheduleSave();
    } catch (error) {
      console.error(
        "Chapter note command failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      commandError =
        "Could not change this note. Your entered text is still available; download a recovery copy before reopening.";
      element("[data-error]").textContent = commandError;
    }
  };
  add.addEventListener("click", () =>
    run(() => {
      selected = ports.add() ?? selected;
      render();
      title.focus();
    }),
  );
  undo.addEventListener("click", () =>
    run(() => {
      selected = ports.undo() ?? selected;
      render();
      title.focus();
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
      if (selected) ports.edit(selected, title.value, body.value);
    });
  title.addEventListener("input", edit);
  body.addEventListener("input", edit);
  render();
  return { render };
}
