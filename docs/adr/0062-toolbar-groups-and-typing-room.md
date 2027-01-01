# Toolbar groups and room below the typed line

Accepted January 1, 2027 for writing-page ticket 16 (critique F47, F48).

The formatting toolbar was twelve loose buttons. On a phone they took five
rows and nothing showed which belonged together. While writing, the line
being typed sat at the very bottom of the window, with the next line out of
sight.

An earlier attempt kept space below the caret with ProseMirror's bottom
`scrollMargin` and `scrollThreshold`. Those apply to every selection change
that asks to be scrolled into view, including pointer selection, so the
page scrolled during a click. A read-only tab then opened no dialog, or the
wrong one, for a footnote or citation marker near the bottom of the window.

## Decision

- **Four named groups.** The toolbar (`Formatting controls`) holds four
  `role="group"` groups: **Text style** (Bold, Italic), **History** (Undo,
  Redo), **Block type** (Paragraph, Heading 1–3, Quotation) and **Insert**
  (Scene break, Insert footnote, Cite source).
- Buttons within a group are 4px apart and groups are 24px apart, or 12px
  between rows, so the groups read apart without dividers. A group wraps
  to the next row whole before its own buttons split.
- History sits at the end of the first row, beside Text style, where those
  two short groups share one row at any width. On a 360px phone the toolbar
  still takes five rows, but 252px instead of 300px, and only Block type and
  Insert split across rows. The DOM order matches the visual order, so Tab
  follows what is seen.
- **Room below the typed line.** After a transaction that changes the text
  and asks to be scrolled into view, the editor scrolls the window so three
  lines of the writing line height stay below the caret
  (`manuscript/typing-room.ts`). Typing, Enter, deleting, pasting and undo
  all qualify. Clicks and drags change only the selection, and a drop is
  marked `pointer`, so the pointer never scrolls the page. The visual
  viewport is used when an on-screen keyboard covers the window.
- ProseMirror's bottom `scrollMargin` and `scrollThreshold` stay at their
  defaults. Only the top keeps the save bar's clearance.
- Focus mode ends the page at the text, so it pads the text's container by
  three lines at the current writing size. The room is there even at 36px
  with line height 3.

## Consequences

- The room follows typing only. Moving the caret to the last line with the
  arrow keys keeps ProseMirror's own 5px margin, as clicks do.
- The toolbar button rules live under `#rich-editor > [role="group"]` in
  `writing.css`; focus mode still hides the whole toolbar.
- `tests/browser/toolbar-and-typing-room.spec.ts` covers the toolbar's
  groups and wrapping at 360px, the room while typing on a phone and in
  focus mode at the largest text size, a click near the bottom that does not
  scroll, and footnote and citation marker clicks near the bottom in the
  writing tab and a read-only tab. Those tests fail when the dropped
  `scrollMargin` approach is restored. `tests/unit/typing-room.test.ts`
  covers which changes count as typing and how far to scroll.
