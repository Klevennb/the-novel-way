import type { Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** Lines of text kept visible below the line being typed. */
export const TYPING_ROOM_LINES = 3;

/**
 * Only typing, deleting, pasting and undo change the text and ask to be
 * scrolled into view. A click or a tap changes the selection alone, so it
 * never scrolls the page: ProseMirror's own bottom margin applied to clicks
 * too, and moved the text under the pointer mid-click.
 */
export function isTypedChange(transaction: Transaction): boolean {
  return (
    transaction.docChanged &&
    transaction.scrolledIntoView &&
    !transaction.getMeta("pointer")
  );
}

/** How far to scroll so `lines` lines of space stay below the caret. */
export function typingRoomScroll(
  caretBottom: number,
  viewportBottom: number,
  lineHeight: number,
  lines = TYPING_ROOM_LINES,
): number {
  return Math.max(
    0,
    Math.ceil(caretBottom + lineHeight * lines - viewportBottom),
  );
}

function lineHeightOf(element: HTMLElement): number {
  const style = getComputedStyle(element);
  const height = Number.parseFloat(style.lineHeight);
  // "normal" has no pixel value; browsers draw it near 1.2 times the size.
  const NORMAL_LINE_HEIGHT = 1.2;
  return Number.isFinite(height)
    ? height
    : Number.parseFloat(style.fontSize) * NORMAL_LINE_HEIGHT;
}

/**
 * After a typed change, scroll the window so a few lines of space stay below
 * the caret. The visual viewport stands in for the window when an on-screen
 * keyboard covers part of it.
 */
export function keepTypingRoom(view: EditorView): void {
  const window = view.dom.ownerDocument.defaultView;
  if (!window || !view.hasFocus()) return;
  const caret = view.coordsAtPos(view.state.selection.head);
  const visual = window.visualViewport;
  const viewportBottom = visual
    ? visual.offsetTop + visual.height
    : window.innerHeight;
  const distance = typingRoomScroll(
    caret.bottom,
    viewportBottom,
    lineHeightOf(view.dom),
  );
  if (distance > 0) window.scrollBy({ top: distance, behavior: "instant" });
}
