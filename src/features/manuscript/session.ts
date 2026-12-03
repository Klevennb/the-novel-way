import { EditorState, type Transaction } from "prosemirror-state";
import { fromEditor, toEditor } from "./conversion";
import type { ManuscriptDocument } from "./document";
import { notesSchema, type Note } from "./notes";
import { mapNotes, validateAnchors } from "./anchors";
import {
  closeHistory,
  history,
  isHistoryTransaction,
  undo,
  redo,
} from "prosemirror-history";
import { applyCommand, type EditorCommand } from "./commands";
import { EditorView } from "prosemirror-view";
import { keymap } from "prosemirror-keymap";
import {
  baseKeymap,
  selectTextblockStart,
  selectTextblockEnd,
} from "prosemirror-commands";

export class EditorSession {
  private state: EditorState;
  private view?: EditorView;
  private onChange?: () => void;

  constructor(document: ManuscriptDocument, notes: Note[]) {
    const doc = toEditor(document, notes);
    validateAnchors(doc, notes);
    this.state = EditorState.create({
      doc,
      plugins: [
        history(),
        keymap({
          Home: selectTextblockStart,
          End: selectTextblockEnd,
          "Mod-z": () => this.undo(),
          "Mod-y": () => this.redo(),
          "Mod-Shift-z": () => this.redo(),
        }),
        keymap(baseKeymap),
      ],
    });
  }

  read() {
    return {
      document: fromEditor(this.state.doc),
      notes: notesSchema.parse(this.state.doc.attrs.notes),
    };
  }

  apply(command: EditorCommand): void {
    this.dispatch(applyCommand(closeHistory(this.state.tr), command));
  }

  undo(): boolean {
    return undo(this.state, (transaction) => this.dispatch(transaction));
  }
  redo(): boolean {
    return redo(this.state, (transaction) => this.dispatch(transaction));
  }

  mount(element: HTMLElement, onChange?: () => void): () => void {
    this.view?.destroy();
    this.onChange = onChange;
    this.view = new EditorView(element, {
      state: this.state,
      dispatchTransaction: (transaction) => this.dispatch(transaction),
      attributes: {
        role: "textbox",
        "aria-label": "Fixture chapter",
        "aria-multiline": "true",
      },
    });
    return () => {
      this.view?.destroy();
      this.view = undefined;
      this.onChange = undefined;
    };
  }

  private dispatch(transaction: Transaction): void {
    if (transaction.docChanged && !isHistoryTransaction(transaction)) {
      const seen = new Set<string>();
      transaction.doc.forEach((node, offset) => {
        let id: unknown = node.attrs.id;
        if (typeof id !== "string" || !id || seen.has(id)) {
          id = crypto.randomUUID();
          transaction.setNodeAttribute(offset, "id", id);
        }
        if (typeof id === "string") seen.add(id);
      });
      const notes = mapNotes(this.read().notes, transaction);
      transaction.setDocAttribute("notes", notes);
    }
    this.state = this.state.apply(transaction);
    this.view?.updateState(this.state);
    this.onChange?.();
  }
}
