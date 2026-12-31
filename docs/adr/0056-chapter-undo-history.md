# Keep undo history across chapter switches

Accepted December 30, 2026 for writing-page ticket 08. This amends
[ADR 0010](0010-formatted-writing-and-preferences.md).

Switching chapters unmounts the editor view. The writing page now keeps
the editor session for the ten most recently visited inactive chapters,
so returning to a chapter restores its undo and redo stacks. The active
editor is additional. Eviction releases only the editing history.

The page matches the book ID, chapter ID and complete canonical document
before reusing a session. A change of editing control clears the cache and
opens a fresh active editor. Current note anchors and marker preferences
are applied on every mount. Closing the page releases all history.
No history is written into the book, backups or browser storage.
