import type { Node } from "prosemirror-model";
import { Plugin, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { findPosition } from "./anchors";
import { stampedNotes, type AnchoredItem } from "./anchor-tracking";

/** The class the editor draws over a passage that has a private note. */
export const NOTE_MARK_CLASS = "passage-note-mark";

interface MarkedPassage {
  noteId: string;
  from: number;
  to: number;
}

const passages = new WeakMap<Node, MarkedPassage[]>();

/**
 * Passages with notes, from the anchors the document attribute tracks.
 * Validation keeps every range anchor inside the document, so a position
 * that cannot be found is only skipped here; the notes panel still shows
 * the note.
 */
function markedPassages(doc: Node): MarkedPassage[] {
  const cached = passages.get(doc);
  if (cached) return cached;
  const found: MarkedPassage[] = [];
  for (const { note } of stampedNotes<AnchoredItem>(doc)) {
    if (note.anchor.kind !== "range") continue;
    const from = findPosition(doc, note.anchor.from);
    const to = findPosition(doc, note.anchor.to);
    if (from !== undefined && to !== undefined && from < to)
      found.push({ noteId: note.id, from, to });
  }
  passages.set(doc, found);
  return found;
}

/**
 * Editor-only marks over passages with notes. They are decorations, so the
 * stored document, the reader and every export never contain them. `title`
 * is the hover hint each mark carries.
 */
export function noteMarks(title: string): Plugin {
  const sets = new WeakMap<Node, DecorationSet>();
  const decorations = (doc: Node) => {
    const cached = sets.get(doc);
    if (cached) return cached;
    const set = DecorationSet.create(
      doc,
      markedPassages(doc).map(({ from, to }) =>
        Decoration.inline(from, to, { class: NOTE_MARK_CLASS, title }),
      ),
    );
    sets.set(doc, set);
    return set;
  };
  return new Plugin({
    props: { decorations: (state) => decorations(state.doc) },
  });
}

/**
 * The notes whose passages hold a position, innermost (shortest) first, so a
 * passage inside a longer one opens its own note.
 */
export function notesAt(doc: Node, position: number): string[] {
  return markedPassages(doc)
    .filter(({ from, to }) => from <= position && position <= to)
    .sort((left, right) => left.to - left.from - (right.to - right.from))
    .map(({ noteId }) => noteId);
}

/** The note whose passage holds the caret or the selection's start. */
export const noteAtSelection = (state: EditorState): string | undefined =>
  notesAt(state.doc, state.selection.from)[0];

/**
 * The note of a clicked mark. Read-only text reports no caret position to
 * ProseMirror's click handlers, so the mark is found from the click itself.
 */
export function clickedNote(
  view: EditorView,
  event: MouseEvent,
): string | undefined {
  if (!(event.target instanceof Element)) return;
  const mark = event.target.closest(`.${NOTE_MARK_CLASS}`);
  if (!mark || !view.dom.contains(mark)) return;
  const position =
    view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ??
    view.posAtDOM(mark, 0);
  return notesAt(view.state.doc, position)[0];
}
