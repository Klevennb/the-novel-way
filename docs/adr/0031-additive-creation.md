# Add novels without replacing a library entry

Accepted December 19, 2026 for bookshelf ticket 05. This supersedes the
creation restrictions of ADRs 0013 and 0030.

Setup at /setup.html starts without a selected entry. Its form serializes
submission. Separate tabs may each submit a novel. IndexedDB serializes
the decision to use the first legacy slot or allocate a fresh entry key.
The dataset, association, head, control, library entry and summary commit
together. A failed transaction leaves the setup unbound for retry.
First-install restore remains guarded against a competing creation. Existing
book restores and transfers retain their safety-copy and revision checks.

The save queue carries the edited chapter alongside the snapshot so later
navigation cannot change a pending save's destination. Only successful edits
advance the local resume position. Reading, opening, selecting chapters and
book-wide preferences leave it alone. A workspace resolves the saved chapter
once at startup against its validated manuscript. Live observations never
redirect a draft. Shelf ties use entry ID for stable ordering.
