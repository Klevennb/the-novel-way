# 11 — Keep passage notes beside the text and marked

**What to build:** Adding a passage note scrolls the passage away, and passages with notes aren't marked. (F32, F33)

**Blocked by:** 10 — Use the width of wide screens

**Status:** ready-for-agent

**Completed:** 2026-12-31

- [x] On wide screens, show the note editor beside its passage; focus it without scrolling the passage out of view.
- [x] Mark passages with notes in the editor only, never in the stored document, reader or export.
- [x] Activating a mark, by pointer or keyboard, opens its note.
- [x] Browser tests cover adding a note without losing the passage, the mark, and that reader and print output have no marks.

## Comments

2026-12-31 (agent): Implemented on `feat/passage-notes-beside-text`
([ADR 0059](../../../docs/adr/0059-passage-notes-stay-beside-the-text.md)).
Beside the text, the side column sticks under the save bar and scrolls in
its own frame, and note fields take focus without scrolling the page, so
the passage stays put. Marks are editor decorations, never stored. A click
on a mark shows its note and keeps the caret in the text; Ctrl+Alt+M (⌘⌥M)
in a marked passage shows the note and moves focus to it. Screen readers
do not reliably announce the marks themselves; the ADR records this.
