# Passage notes stay beside the text and are marked in it

Accepted December 31, 2026 for writing-page ticket 11. This builds on
[ADR 0011](0011-passage-note-attachments.md) and
[ADR 0058](0058-wide-screens-widen-the-side-column.md).

Adding a note to a passage far down a chapter moved focus to the note's
title, so the browser scrolled the page up to the notes panel and the
passage went out of view. Nothing in the text showed which passages had
notes.

## Decision

- **The side column stays in view.** Wherever the notes are beside the
  text (wider than 48rem, at least 30rem tall), the side column sticks
  under the save bar. It is at most one window tall and scrolls in its own
  frame when its contents are taller. `trackSaveBarHeight` publishes the
  save bar's height as `--save-bar-height`, so the column starts where the
  bar ends even when a failure message makes the bar wrap.
- **Focus without scrolling the page first.** The notes panel focuses its
  fields with `preventScroll` and then scrolls them into view only as far
  as needed. Beside the text that moves only the side column, so the page
  and the passage stay where they are. In one column the page scrolls to
  the field, as before.
- **Marks are decorations.** `manuscript/note-marks.ts` draws an inline
  ProseMirror decoration over every attached passage, from the anchors the
  editor already tracks. Decorations exist only in the editor view, so the
  stored document, the reader, print and every export never contain them.
  A chapter note, a picture note or a detached note has no mark.
- **Opening a note.** A click on a mark shows its note in the panel and
  leaves the caret where it was clicked, so writing in a marked passage
  carries on. With the caret in a marked passage, Ctrl+Alt+M (⌘⌥M on Apple
  devices, the Google Docs comment shortcut) shows the note and moves focus
  to its text. Where passages nest, the innermost note opens. Each mark's
  hover text names both ways.

## Why a scrolling side column

DESIGN.md kept scrolling frames to boards, maps, tables and fixed pages.
The side column is an exception. With a note open the notes panel alone is
about 1,075px tall, more than most windows. A sticky column without its own
scrolling would hide its lower part, including Organize chapters, until the
end of the chapter. Positioning each note next to its passage, as some
editors do, needs measuring and collision handling that this page does not
need yet.

## Consequences

- The mark is a 10% Pine Ink tint with a dotted Pine Ink underline. The
  underline keeps the mark visible without colour and in forced colours.
- Screen readers do not reliably announce the marks: decorations add no
  text, only a class and hover text. The shortcut can be tried anywhere,
  since outside a marked passage it changes nothing, and the notes panel
  still lists every note with its passage and **Go to passage**.
- `tests/browser/passage-note-marks.spec.ts` checks that adding a note at
  the 45th of 60 paragraphs keeps the page still, the passage and note in
  view, and the note in view as the chapter scrolls; marks, pointer and
  keyboard opening; and that the reader, the PDF and the saved book have no
  marks. `tests/unit/note-marks.test.ts` checks nesting and which notes are
  marked.
