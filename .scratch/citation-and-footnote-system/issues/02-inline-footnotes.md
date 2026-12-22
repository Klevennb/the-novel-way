# 02 — Inline footnotes

**What to build:** Write a reader-facing footnote at the cursor in a chapter and manage it from its numbered superscript in the editor view.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-21

- [x] Insert a marker without replacing nearby prose. Activate it by pointer or keyboard to read or edit the footnote and return focus to the reference. Removing it is reversible with undo.
- [x] Number markers from 1 in reading order within each chapter. Insertion and removal update displayed numbers without changing which text each marker opens.
- [x] Preserve marker identity and footnote text through surrounding edits, paragraph splits and joins, undo, redo and reopening. Deleting a passage containing a marker must be reversible with its footnote intact.
- [x] Keep footnotes in the versioned manuscript representation independent of editor internals. Keep private notes separate. Neither markers nor footnote text contribute to word counts or daily growth.
- [x] Older chapters open unchanged. Retain unsaved drafts on failure and preserve footnotes through offline reopening, chapter trash and restoration, restore points, book backups and book transfers. Unsupported content remains recoverable.
- [x] Test editor round trips, numbering, progress, invalid data and recovery. Exercise insertion, editing, deletion, undo and reopening in a browser using the keyboard.
