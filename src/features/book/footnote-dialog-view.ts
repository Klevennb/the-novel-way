import { guardDialogEntries } from "../../shared/ui/dialog-guard";
import { FootnoteError, type Footnote } from "../manuscript";

/**
 * Title a marker dialog by its kind and number. A symbol label follows for
 * sighted authors only; screen readers already hear the number.
 */
export function titleMarker(
  title: HTMLElement,
  heading: string,
  marker?: Pick<Footnote, "number" | "label">,
): void {
  title.textContent = heading;
  if (!marker || marker.label === String(marker.number)) return;
  const symbol = document.createElement("span");
  symbol.setAttribute("aria-hidden", "true");
  symbol.textContent = ` (${marker.label})`;
  title.append(symbol);
}

/** The editor operations the dialog needs; changes are undoable edits. */
export interface FootnoteEditor {
  footnotes(): Footnote[];
  insertFootnote(body: string): string;
  editFootnote(id: string, body: string): boolean;
  removeFootnote(id: string): void;
  returnToFootnote(id: string): void;
}
export interface FootnoteDialogPorts {
  editor(): FootnoteEditor | undefined;
  /** Book/chapter identity, rechecked before a change is applied. */
  identity(): string;
  editable(): boolean;
  /** Return focus to the chapter text, keeping its selection. */
  focusEditor(): void;
}
type Target =
  | { mode: "insert"; identity: string }
  | { mode: "edit"; identity: string; id: string; original: string };

export const footnoteDialogMarkup = `<dialog id="footnote-dialog" aria-labelledby="footnote-title"><h2 id="footnote-title"></h2><p data-footnote-read-only>Read-only. Take editing control to change footnotes.</p><label for="footnote-text">Footnote text</label><textarea id="footnote-text" rows="5"></textarea><p data-footnote-error role="alert"></p><div class="footnote-actions"><button type="button" data-footnote-save data-main>Save footnote</button><button type="button" data-footnote-remove>Remove footnote</button><button type="button" data-footnote-cancel>Cancel</button></div></dialog><p class="visually-hidden" data-footnote-announcer aria-live="polite"></p>`;

export function mountFootnoteDialog(
  root: HTMLElement,
  ports: FootnoteDialogPorts,
) {
  const part = <T extends HTMLElement>(selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing footnote control: ${selector}`);
    return found;
  };
  const dialog = part<HTMLDialogElement>("#footnote-dialog");
  const title = part("#footnote-title");
  const text = part<HTMLTextAreaElement>("#footnote-text");
  const error = part("[data-footnote-error]");
  const readOnly = part("[data-footnote-read-only]");
  const save = part<HTMLButtonElement>("[data-footnote-save]");
  const remove = part<HTMLButtonElement>("[data-footnote-remove]");
  const cancel = part<HTMLButtonElement>("[data-footnote-cancel]");
  const announcer = part("[data-footnote-announcer]");
  let target: Target | undefined;

  const dirty = () =>
    !!target && text.value !== (target.mode === "edit" ? target.original : "");
  const show = (
    next: Target,
    heading: string,
    body: string,
    marker?: Footnote,
  ) => {
    target = next;
    const editable = ports.editable();
    titleMarker(title, heading, marker);
    text.value = body;
    text.readOnly = !editable;
    readOnly.hidden = editable;
    save.hidden = !editable;
    remove.hidden = !editable || next.mode === "insert";
    cancel.textContent = editable ? "Cancel" : "Close";
    error.textContent = "";
    announcer.textContent = "";
    dialog.showModal();
    text.focus();
  };
  /** Close and put focus back on the reference, or the cursor for inserts. */
  const finish = (returnTo?: string) => {
    target = undefined;
    if (dialog.open) dialog.close();
    const editor = ports.editor();
    if (returnTo && editor) editor.returnToFootnote(returnTo);
    else ports.focusEditor();
  };
  const editor = (): FootnoteEditor => {
    const current = ports.editor();
    if (!current || target?.identity !== ports.identity())
      throw new FootnoteError(
        "The chapter changed while this footnote was open. Copy your text, then cancel.",
      );
    return current;
  };
  const attempt = (change: () => void) => {
    try {
      change();
    } catch (failure) {
      error.textContent =
        failure instanceof FootnoteError
          ? failure.message
          : "The footnote could not be changed. Your text is kept; copy it before cancelling.";
      if (!(failure instanceof FootnoteError))
        console.error(
          "Footnote change failed",
          failure instanceof Error ? failure.name : "Unknown error",
        );
      text.focus();
    }
  };

  save.addEventListener("click", () =>
    attempt(() => {
      if (!target) return;
      if (target.mode === "insert") {
        finish(editor().insertFootnote(text.value));
        announcer.textContent = "Footnote added.";
        return;
      }
      const { id } = target;
      editor().editFootnote(id, text.value);
      finish(id);
    }),
  );
  remove.addEventListener("click", () =>
    attempt(() => {
      if (target?.mode !== "edit") return;
      editor().removeFootnote(target.id);
      finish();
      announcer.textContent = "Footnote removed. Undo restores it.";
    }),
  );
  cancel.addEventListener("click", () =>
    finish(target?.mode === "edit" ? target.id : undefined),
  );
  // Escape never discards typed text: Cancel is the explicit discard.
  guardDialogEntries(dialog, {
    dirty,
    refused: () => {
      error.textContent =
        "Save the footnote, or choose Cancel to discard your changes.";
      text.focus();
    },
  });
  // With nothing typed, Escape returns to the reference like Cancel does.
  dialog.addEventListener("cancel", (event) => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    finish(target?.mode === "edit" ? target.id : undefined);
  });

  return {
    /** Start a new footnote at the editor's selection. */
    openNew() {
      show({ mode: "insert", identity: ports.identity() }, "New footnote", "");
    },
    /** Read or edit an existing footnote by its identity. */
    open(id: string) {
      const footnote = ports
        .editor()
        ?.footnotes()
        .find((item) => item.id === id);
      if (footnote?.kind !== "footnote") return;
      show(
        {
          mode: "edit",
          identity: ports.identity(),
          id,
          original: footnote.body,
        },
        `Footnote ${footnote.number}`,
        footnote.body,
        footnote,
      );
    },
    hasUnsafeWork: () => dialog.open && dirty(),
    recoveryDraft: () => ({
      identity: target?.identity,
      footnoteId: target?.mode === "edit" ? target.id : undefined,
      text: text.value,
    }),
    dispose() {
      target = undefined;
      if (dialog.open) dialog.close();
    },
  };
}
