import { Slice } from "prosemirror-model";
import { editorSchema } from "./editor-schema";
import {
  EditorState,
  TextSelection,
  type Transaction,
} from "prosemirror-state";
import { fromEditor, toEditor } from "./conversion";
import type { ManuscriptDocument, MediaBlock } from "./document";
import type { PictureAnchor, RangeAnchor } from "./notes";
import { absolutePosition, selectionAnchor, validateAnchors } from "./anchors";
import {
  anchorsAfter,
  placeAnchors,
  stampedNotes,
  type AnchoredItem,
} from "./anchor-tracking";
import {
  closeHistory,
  history,
  isHistoryTransaction,
  undo,
  redo,
} from "prosemirror-history";
import { applyCommand, type EditorCommand } from "./commands";
import {
  insertMedia,
  mediaBlocks,
  mediaPosition,
  moveMedia,
  removeMedia,
  replaceMedia,
  selectedMedia,
  selectMedia,
} from "./picture-commands";
import { pictureNodeView, type PictureSource } from "./picture-view";
import {
  canInsertFootnote,
  citationReadOnly,
  editFootnote,
  editorFootnotes,
  footnoteReadOnly,
  insertCitationReference,
  insertFootnote,
  removeFootnote,
  retargetCitationReference,
  returnToFootnote,
  selectedFootnote,
  uniqueFootnoteIds,
  type Footnote,
} from "./footnote-commands";
import {
  footnoteClick,
  footnoteReadOnlyClick,
  footnoteNodeView,
  footnoteNumbers,
  markerStyleOf,
  withMarkerStyle,
} from "./footnote-view";
import type { MarkerStyle } from "./marker-labels";
import {
  EDITOR_SHORTCUTS as KEYS,
  applePlatform,
  describeShortcut,
} from "./shortcuts";
import { clickedNote, noteAtSelection, noteMarks } from "./note-marks";
import { EditorView } from "prosemirror-view";
import { isTypedChange, keepTypingRoom } from "./typing-room";
import { smartPunctuation } from "./smart-punctuation";
import { keymap } from "prosemirror-keymap";
import {
  baseKeymap,
  toggleMark,
  selectTextblockStart,
  selectTextblockEnd,
} from "prosemirror-commands";

/** Marks a transaction that only places anchors decided outside the editor. */
const PLACEMENT = "the-novel-way/anchor-placement";

/** A toolbar command can take focus before the last selectionchange arrives. */
function syncSelectionOnBlur(view: EditorView) {
  const selection = view.dom.ownerDocument.getSelection();
  if (!view.editable || view.composing || !selection) return false;
  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
  if (
    !anchorNode ||
    !focusNode ||
    !view.dom.contains(anchorNode) ||
    !view.dom.contains(focusNode) ||
    !(view.state.selection instanceof TextSelection)
  )
    return false;
  const anchor = view.posAtDOM(anchorNode, anchorOffset);
  const head = view.posAtDOM(focusNode, focusOffset);
  const { doc } = view.state;
  const next = TextSelection.between(doc.resolve(anchor), doc.resolve(head));
  if (!next.eq(view.state.selection))
    view.dispatch(view.state.tr.setSelection(next));
  return false;
}

type FormatKind =
  "bold" | "italic" | "paragraph" | "quotation" | "heading" | "scene-break";

export class EditorSession<T extends AnchoredItem> {
  private state: EditorState;
  private stamps = 0;
  private view?: EditorView;
  private onChange?: () => void;
  private editable = true;
  private onError?: (error: unknown) => void;
  private onFootnote?: (id: string) => void;
  private onNote?: (id: string, focus: boolean) => void;
  private onInsertFootnote?: () => void;
  private typingRoom = false;
  private smartTyping: () => boolean = () => false;

  constructor(
    document: ManuscriptDocument,
    notes: T[],
    private readonly parse: (raw: unknown) => T[],
  ) {
    const doc = toEditor(
      document,
      notes.map((note) => ({ stamp: 0, note })),
    );
    validateAnchors(doc, notes);
    this.state = EditorState.create({
      doc,
      plugins: [
        history(),
        smartPunctuation(() => this.smartTyping()),
        footnoteNumbers(),
        noteMarks(
          `Private note. Click to show it, or press ${describeShortcut("note", applePlatform).text}.`,
        ),
        keymap({
          Enter: () => this.activateSelectedFootnote(),
          Home: selectTextblockStart,
          End: selectTextblockEnd,
          [KEYS.undo]: () => this.undo(),
          [KEYS.redo]: () => this.redo(),
          "Mod-Shift-z": () => this.redo(),
          // Formatting keys are always claimed, so a read-only tab never
          // falls through to a browser shortcut such as Ctrl+B for bookmarks.
          [KEYS.bold]: this.formatKey("bold"),
          [KEYS.italic]: this.formatKey("italic"),
          [KEYS.paragraph]: this.formatKey("paragraph"),
          [KEYS.heading1]: this.formatKey("heading", 1),
          [KEYS.heading2]: this.formatKey("heading", 2),
          [KEYS.heading3]: this.formatKey("heading", 3),
          [KEYS["scene-break"]]: this.formatKey("scene-break"),
          [KEYS.note]: () => this.openNoteAtSelection(),
          [KEYS.footnote]: () => {
            if (!this.onInsertFootnote) return false;
            this.onInsertFootnote();
            return true;
          },
          "Alt-ArrowUp": () => this.moveSelectedMedia(-1),
          "Alt-ArrowDown": () => this.moveSelectedMedia(1),
        }),
        keymap(baseKeymap),
      ],
    });
  }

  read(): { document: ManuscriptDocument; notes: T[] } {
    return {
      document: fromEditor(this.state.doc),
      notes: this.parse(
        stampedNotes<T>(this.state.doc).map((item) => item.note),
      ),
    };
  }

  /** The selected text as a passage anchor, if it encloses any characters. */
  selectionAnchor(): RangeAnchor | undefined {
    const { from, to } = this.state.selection;
    return selectionAnchor(this.state.doc, from, to);
  }

  /** The selected picture as an attachment target, if one is selected. */
  selectedPictureAnchor(): PictureAnchor | undefined {
    const block = selectedMedia(this.state);
    return block?.kind === "picture"
      ? { kind: "picture", blockId: block.id }
      : undefined;
  }

  /** Select and scroll to a surviving passage or picture; content is unchanged. */
  reveal(anchor: RangeAnchor | PictureAnchor): void {
    if (anchor.kind === "picture") {
      this.selectMedia(anchor.blockId);
      this.view?.dom.focus({ preventScroll: true });
      return;
    }
    const doc = this.state.doc;
    const selection = TextSelection.create(
      doc,
      absolutePosition(doc, anchor.from),
      absolutePosition(doc, anchor.to),
    );
    this.dispatch(this.state.tr.setSelection(selection).scrollIntoView());
    const view = this.view;
    if (!view) return;
    if (this.editable) {
      view.focus();
      return;
    }
    // A read-only view does not draw its selection, but reading still
    // needs to show the passage.
    view.dom.focus({ preventScroll: true });
    const start = view.domAtPos(selection.from);
    const end = view.domAtPos(selection.to);
    view.dom.ownerDocument
      .getSelection()
      ?.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
  }

  /**
   * Adopt anchors placed outside the editor (creation, reattachment, removal)
   * without adding an undo step, so text undo never reverses them.
   */
  placeNotes(notes: T[]): void {
    validateAnchors(this.state.doc, notes);
    const next = placeAnchors(
      stampedNotes<T>(this.state.doc),
      notes,
      () => ++this.stamps,
    );
    if (!next) return;
    this.dispatch(
      this.state.tr
        .setDocAttribute("notes", next)
        .setMeta("addToHistory", false)
        .setMeta(PLACEMENT, true),
    );
  }

  /** Pictures and placeholders in chapter order. */
  mediaBlocks(): MediaBlock[] {
    return mediaBlocks(this.state.doc);
  }
  /** The picture or placeholder the editor has selected, if any. */
  selectedMedia(): MediaBlock | undefined {
    return selectedMedia(this.state);
  }
  /** Insert a picture or placeholder after the selected block. */
  insertMedia(block: MediaBlock): void {
    this.edit(insertMedia(this.state, block));
  }
  /** Update or fill a picture block in place, keeping its identity. */
  replaceMedia(block: MediaBlock): void {
    this.edit(replaceMedia(this.state, block));
  }
  /** Move past the neighbouring block; false at the chapter boundary. */
  moveMedia(id: string, direction: -1 | 1): boolean {
    const transaction = moveMedia(this.state, id, direction);
    if (!transaction) return false;
    this.edit(transaction);
    return true;
  }
  /** Remove a picture block; notes attached to it become detached. */
  removeMedia(id: string): void {
    this.edit(removeMedia(this.state, id));
  }
  /** Select a picture or placeholder and scroll it into view. */
  selectMedia(id: string): void {
    this.dispatch(selectMedia(this.state, id));
    if (!this.view) return;
    const dom = this.view.nodeDOM(mediaPosition(this.state.doc, id));
    if (dom instanceof HTMLElement) dom.scrollIntoView({ block: "nearest" });
  }
  private moveSelectedMedia(direction: -1 | 1): boolean {
    const block = selectedMedia(this.state);
    if (!block || !this.editable) return false;
    this.moveMedia(block.id, direction);
    return true;
  }
  /** Commit one undoable picture or footnote change, refusing read-only views. */
  private edit(
    transaction: Transaction,
    readOnly = () => new Error("This chapter is read-only."),
  ): void {
    if (!this.editable) throw readOnly();
    this.dispatch(closeHistory(transaction));
  }

  /** Footnotes in chapter reading order, numbered from 1. */
  footnotes(): Footnote[] {
    return editorFootnotes(this.state.doc, markerStyleOf(this.state));
  }
  /** Relabel markers in the book's style; content and undo are unchanged. */
  setMarkerStyle(style: MarkerStyle): void {
    if (markerStyleOf(this.state) === style) return;
    this.dispatch(withMarkerStyle(this.state.tr, style));
  }
  /** The footnote whose marker is selected, if any. */
  selectedFootnote(): Footnote | undefined {
    return selectedFootnote(this.state);
  }
  /** Whether a footnote can be added where the selection ends. */
  canInsertFootnote(): boolean {
    return this.editable && canInsertFootnote(this.state);
  }
  /** Add a footnote after the selection as one undoable step; returns its ID. */
  insertFootnote(body: string): string {
    const id = crypto.randomUUID();
    this.edit(insertFootnote(this.state, body, id), footnoteReadOnly);
    return id;
  }
  /** Change a footnote's text; false when the text was already the same. */
  editFootnote(id: string, body: string): boolean {
    const transaction = editFootnote(this.state, id, body);
    if (transaction) this.edit(transaction, footnoteReadOnly);
    return !!transaction;
  }
  /** Remove a footnote marker and its text; undo restores both. */
  removeFootnote(id: string): void {
    this.edit(removeFootnote(this.state, id), footnoteReadOnly);
  }
  /** Cite a citation after the selection as one undoable step; returns its ID. */
  insertCitationReference(citationId: string): string {
    const id = crypto.randomUUID();
    const transaction = insertCitationReference(this.state, citationId, id);
    this.edit(transaction, citationReadOnly);
    return id;
  }
  /** Point one reference at another citation; false when already there. */
  retargetCitationReference(id: string, citationId: string): boolean {
    const transaction = retargetCitationReference(this.state, id, citationId);
    if (transaction) this.edit(transaction, citationReadOnly);
    return !!transaction;
  }
  /** Remove one citation reference; the citation and other references stay. */
  removeCitationReference(id: string): void {
    this.edit(removeFootnote(this.state, id, "citation"), citationReadOnly);
  }
  /**
   * Focus the text and show the editor's own selection. Focusing the element
   * directly would let the browser move the cursor to the chapter start.
   */
  focus(): void {
    if (this.editable) this.view?.focus();
    else this.view?.dom.focus({ preventScroll: true });
  }
  /** The cursor as document positions, to return to this place later. */
  cursor(): { anchor: number; head: number } {
    const { anchor, head } = this.state.selection;
    return { anchor, head };
  }
  /**
   * Put the cursor back where `cursor` left it, clamped to the chapter as
   * it is now. Positions inside a picture or break move to nearby text.
   */
  placeCursor(cursor: { anchor: number; head: number }, reveal = false): void {
    const { doc } = this.state;
    const clamp = (position: number) =>
      Math.min(Math.max(Math.trunc(position), 0), doc.content.size);
    const selection = TextSelection.between(
      doc.resolve(clamp(cursor.anchor)),
      doc.resolve(clamp(cursor.head)),
    );
    const transaction = this.state.tr.setSelection(selection);
    this.dispatch(reveal ? transaction.scrollIntoView() : transaction);
  }
  /** Put the cursor back beside a footnote's marker and focus the editor. */
  returnToFootnote(id: string): void {
    const transaction = returnToFootnote(this.state, id);
    if (transaction) this.dispatch(transaction);
    this.focus();
  }
  /** Open the note on the passage at the caret; false if it has none. */
  private openNoteAtSelection(): boolean {
    const id = noteAtSelection(this.state);
    if (!id || !this.onNote) return false;
    this.onNote(id, true);
    return true;
  }
  private activateSelectedFootnote(): boolean {
    const footnote = selectedFootnote(this.state);
    if (!footnote || !this.onFootnote) return false;
    this.onFootnote(footnote.id);
    return true;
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

  private formatKey(kind: FormatKind, level?: 1 | 2 | 3) {
    return () => {
      this.format(kind, level);
      return true;
    };
  }
  format(kind: FormatKind, level: 1 | 2 | 3 = 2): void {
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
          !("runs" in block) ||
          block.runs.some((run) => !("text" in run) || run.text.length > 0),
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
      /** Local display URLs for picture blocks. */
      pictureSource?: PictureSource;
      /** Open a footnote activated by pointer or by Enter on its marker. */
      onFootnote?: (id: string) => void;
      /**
       * Show the note on a passage: by a click on its mark, which leaves
       * focus in the text, or by the note shortcut, which moves focus to it.
       */
      onNote?: (id: string, focus: boolean) => void;
      /** The footnote shortcut: open the selected marker or start a new one. */
      onInsertFootnote?: () => void;
      /** Pixels the caret keeps from the window's top, below sticky bars. */
      topClearance?: number;
      /** Keep a few lines of space below the caret while typing. */
      typingRoom?: boolean;
      /** Whether typed quotes and dashes become typographic ones now. */
      smartPunctuation?: () => boolean;
    } = {},
  ): () => void {
    this.view?.destroy();
    this.onChange = onChange;
    this.onError = options.onError;
    this.onFootnote = options.onFootnote;
    this.onNote = options.onNote;
    this.onInsertFootnote = options.onInsertFootnote;
    this.typingRoom = options.typingRoom ?? false;
    this.smartTyping = options.smartPunctuation ?? (() => false);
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
      ...(options.topClearance
        ? {
            scrollMargin: {
              top: options.topClearance,
              right: 5,
              bottom: 5,
              left: 5,
            },
            scrollThreshold: {
              top: options.topClearance,
              right: 0,
              bottom: 0,
              left: 0,
            },
          }
        : {}),
      nodeViews: {
        footnote: footnoteNodeView,
        ...(options.pictureSource
          ? { picture: pictureNodeView(options.pictureSource) }
          : {}),
      },
      handleClickOn: footnoteClick(() => this.onFootnote),
      handleDOMEvents: {
        blur: syncSelectionOnBlur,
        click: (view, event) => {
          if (footnoteReadOnlyClick(() => this.onFootnote)(view, event))
            return true;
          const id = this.onNote && clickedNote(view, event);
          // The click still places the caret, so writing carries on.
          if (id) this.onNote?.(id, false);
          return false;
        },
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
      this.onFootnote = undefined;
      this.onNote = undefined;
      this.onInsertFootnote = undefined;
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
      uniqueFootnoteIds(transaction, () => crypto.randomUUID());
    }
    // Undo/redo also passes through here so later-placed anchors survive.
    // Placements set the attribute themselves and change no content.
    if (transaction.docChanged && !transaction.getMeta(PLACEMENT))
      transaction.setDocAttribute("notes", anchorsAfter<T>(transaction));
    this.state = this.state.apply(transaction);
    this.view?.updateState(this.state);
    if (this.view && this.typingRoom && isTypedChange(transaction))
      keepTypingRoom(this.view);
    this.onChange?.();
  }
}
