import { Slice } from "prosemirror-model";
import { editorSchema } from "./editor-schema";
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
  toggleMark,
  selectTextblockStart,
  selectTextblockEnd,
} from "prosemirror-commands";

export class EditorSession {
  private state: EditorState;
  private view?: EditorView;
  private onChange?: () => void;
  private editable = true;
  private onError?: (error: unknown) => void;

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

  recoveryData(): unknown {
    return this.state.doc.toJSON();
  }

  apply(command: EditorCommand): void {
    this.dispatch(applyCommand(closeHistory(this.state.tr), command));
  }

  undo(): boolean {
    if (!this.editable) return false;
    return undo(this.state, (transaction) => this.dispatch(transaction));
  }
  redo(): boolean {
    if (!this.editable) return false;
    return redo(this.state, (transaction) => this.dispatch(transaction));
  }

  format(
    kind:
      "bold" | "italic" | "paragraph" | "quotation" | "heading" | "scene-break",
    level: 1 | 2 | 3 = 2,
  ): void {
    if (!this.editable) return;
    const dispatch = (transaction: Transaction) =>
      this.dispatch(closeHistory(transaction));
    if (kind === "bold" || kind === "italic") {
      const mark = editorSchema.marks[kind];
      if (mark) toggleMark(mark)(this.state, dispatch);
    } else if (kind === "scene-break") {
      // Insert beside the selected block, preserving all selected prose.
      const end = this.state.selection.$to.depth
        ? this.state.selection.$to.after(1)
        : this.state.selection.to;
      dispatch(
        this.state.tr.insert(
          end,
          editorSchema.node(kind, { id: crypto.randomUUID() }),
        ),
      );
    } else {
      const node = editorSchema.nodes[kind];
      const transaction = this.state.tr;
      this.state.doc.nodesBetween(
        this.state.selection.from,
        this.state.selection.to,
        (block, position) => {
          if (node && block.isTextblock)
            transaction.setNodeMarkup(position, node, {
              id: block.attrs.id,
              ...(kind === "heading" ? { level } : {}),
            });
        },
      );
      dispatch(transaction);
    }
    this.view?.focus();
  }

  controls() {
    const { from, to, $from, empty } = this.state.selection;
    const active = (kind: "bold" | "italic") => {
      const mark = editorSchema.marks[kind];
      return (
        !!mark &&
        (empty
          ? mark.isInSet(this.state.storedMarks ?? $from.marks()) !== undefined
          : this.state.doc.rangeHasMark(from, to, mark))
      );
    };
    const block = $from.depth ? $from.parent : this.state.doc.firstChild;
    return {
      bold: active("bold"),
      italic: active("italic"),
      block: block?.type.name,
      level: block?.attrs.level,
      canUndo: undo(this.state),
      canRedo: redo(this.state),
    };
  }

  setEditable(editable: boolean): void {
    this.editable = editable;
    this.view?.setProps({ editable: () => this.editable });
  }

  paste(document: ManuscriptDocument): void {
    if (!this.editable) return;
    if (
      !document.blocks.some(
        (block) =>
          !("runs" in block) || block.runs.some((run) => run.text.length > 0),
      )
    )
      return;
    const content = toEditor(document).content;
    const inline =
      document.blocks.length === 1 && document.blocks[0]?.kind === "paragraph";
    this.dispatch(
      closeHistory(this.state.tr)
        .replaceSelection(new Slice(content, inline ? 1 : 0, inline ? 1 : 0))
        .scrollIntoView(),
    );
    this.view?.focus();
  }

  mount(
    element: HTMLElement,
    onChange?: () => void,
    options: {
      label?: string;
      onPaste?: (html: string, text: string) => void;
      onError?: (error: unknown) => void;
    } = {},
  ): () => void {
    this.view?.destroy();
    this.onChange = onChange;
    this.onError = options.onError;
    this.view = new EditorView(element, {
      state: this.state,
      dispatchTransaction: (transaction) => {
        try {
          this.dispatch(transaction);
        } catch (error) {
          if (this.onError) this.onError(error);
          else throw error;
        }
      },
      editable: () => this.editable,
      handleDOMEvents: {
        paste: (_view, event) => {
          if (!options.onPaste) return false;
          event.preventDefault();
          if (!this.editable) return true;
          try {
            options.onPaste(
              event.clipboardData?.files.length
                ? "<unsupported-file></unsupported-file>"
                : (event.clipboardData?.getData("text/html") ?? ""),
              event.clipboardData?.getData("text/plain") ?? "",
            );
          } catch (error) {
            if (this.onError) this.onError(error);
            else throw error;
          }
          return true;
        },
      },
      attributes: () => ({
        role: "textbox",
        "aria-label": options.label ?? "Fixture chapter",
        "aria-multiline": "true",
        "aria-readonly": String(!this.editable),
        tabindex: "0",
      }),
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
