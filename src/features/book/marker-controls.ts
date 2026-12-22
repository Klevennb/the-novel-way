import type { Citation } from "../citations/content";
import type { Footnote } from "../manuscript";
import {
  citationReferenceDialogMarkup,
  mountCitationReferenceDialog,
  type CitationReferenceEditor,
} from "./citation-reference-dialog";
import {
  footnoteDialogMarkup,
  mountFootnoteDialog,
  type FootnoteEditor,
} from "./footnote-dialog-view";

export const markerDialogsMarkup =
  footnoteDialogMarkup + citationReferenceDialogMarkup;

export interface MarkerEditor extends FootnoteEditor, CitationReferenceEditor {
  selectedFootnote(): Footnote | undefined;
  canInsertFootnote(): boolean;
}
export interface MarkerControlPorts {
  editor(): MarkerEditor | undefined;
  identity(): string;
  /** Whether this tab may change the active chapter. */
  editable(): boolean;
  hasChapter(): boolean;
  citations(): readonly Citation[];
  focusEditor(): void;
  addCitation(resume: () => void): void;
  failed(error: unknown): void;
}

function button(id: string, label: string, run: () => void) {
  const element = document.createElement("button");
  element.type = "button";
  element.id = id;
  element.textContent = label;
  // Keep the editor's selection: the marker goes where the cursor was.
  element.addEventListener("mousedown", (event) => event.preventDefault());
  element.addEventListener("click", run);
  return element;
}

/**
 * Toolbar buttons and dialogs for the chapter's numbered markers: footnotes
 * and citation references share one sequence, so a selected marker of
 * either kind opens from the same button, by pointer or by Enter.
 */
export function mountMarkerControls(
  root: HTMLElement,
  ports: MarkerControlPorts,
) {
  const footnotes = mountFootnoteDialog(root, ports);
  const citations = mountCitationReferenceDialog(root, ports);
  const open = (id: string) => {
    const marker = ports
      .editor()
      ?.footnotes()
      .find((item) => item.id === id);
    if (marker?.kind === "citation") citations.open(id);
    else if (marker) footnotes.open(id);
  };
  const guarded = (run: () => void) => () => {
    try {
      run();
    } catch (error) {
      ports.failed(error);
    }
  };
  const footnoteButton = button(
    "footnote-button",
    "Insert footnote",
    guarded(() => {
      const editor = ports.editor();
      const selected = editor?.selectedFootnote();
      if (selected) open(selected.id);
      else if (editor?.canInsertFootnote()) footnotes.openNew();
    }),
  );
  const citeButton = button(
    "cite-button",
    "Cite source",
    guarded(() => {
      if (ports.editor()?.canInsertFootnote()) citations.openNew();
    }),
  );
  return {
    buttons: [footnoteButton, citeButton] as const,
    open,
    update() {
      const editor = ports.editor();
      if (!editor) return;
      // A selected marker opens, readable without editing control.
      const selected = editor.selectedFootnote();
      const verb = ports.editable() ? "Edit" : "Read";
      footnoteButton.textContent = !selected
        ? "Insert footnote"
        : selected.kind === "citation"
          ? `Open citation ${selected.number}`
          : `${verb} footnote ${selected.number}`;
      const canInsert = ports.editable() && editor.canInsertFootnote();
      footnoteButton.disabled = selected ? !ports.hasChapter() : !canInsert;
      citeButton.disabled = !canInsert;
    },
    hasUnsafeWork: () => footnotes.hasUnsafeWork(),
    footnoteDraft: () =>
      footnotes.hasUnsafeWork() ? footnotes.recoveryDraft() : undefined,
    dispose() {
      footnotes.dispose();
      citations.dispose();
    },
  };
}
