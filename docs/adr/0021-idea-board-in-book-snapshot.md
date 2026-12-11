# Keep the idea board in the book snapshot with persistent graph trash

Accepted December 10, 2026 for ticket 23. Book schema 9 adds `ideaBoard`.
Database version 6, document version 1, word-count version 1, backup formats
1–4 and transfer formats 1–3 are unchanged.

**One board, embedded in the book.** The board is a field of the existing
book snapshot, not a separate store or record. Board commands go through the
same `WritingSession` queue, ownership fencing and transaction as prose,
notes and chapters. A board change can never commit against a different book
revision, and backups, transfers, retained recovery copies and recovery
downloads carry it without new code paths. A book has exactly one board, so
it needs no board identity. Separate stores would make sense for very large
graphs or for the named mind maps of ticket 24; neither applies here.

**Plain text, stable identities.** Cards have an ID, kind (character, place,
scene, loose idea), title, body, whole-unit position within
`BOARD_EXTENT` (4000 × 3000) and chapter IDs. Connections have an ID, source
and target card IDs and a label (empty means unlabeled). Cycles and parallel
connections are allowed; a card cannot connect to itself. The cards array is
the list order; position is spatial only. Text is rendered with DOM text APIs,
never as HTML.

**Removal is persistent and reversible.** Removing a card moves it, with its
list index and removal time, to `cardTrash`. Every live connection touching
it moves to `connectionTrash` with reason `endpoint-removed`. Restoring a card
puts it back at its index clamped to the current list, then returns those
suspended connections whose two cards are both live. A connection the author
removed (`explicit`) stays removed until restored on its own, which needs both
cards live; otherwise the message names the card to restore first. Trash
never expires and has no permanent delete in this ticket. Restoring out of
removal order is complete but can reorder cards, because each index is
clamped to the list as it is at that time.

**Graphs are validated where books are.** `savedWritingBookSchema` checks
unique card and connection identities across live and trash, active
connections with two live cards, retained connections whose cards exist,
suspended connections that still have a removed card, and chapter links that
resolve to a live or trashed chapter. Anything else, or any unknown field,
keeps the stored book in recovery. Inside the save transaction,
`validateIdeaBoardTransition` refuses a snapshot that drops a committed card
or connection, changes a trash entry, restores an entity with different
content or moves something to trash with different content or position.

**Chapter links follow identity.** Links store chapter IDs, so reordering and
renaming chapters only changes what is displayed. Links to a chapter in
chapter trash are kept and shown as "(unavailable: in chapter trash)", never
moved to whatever chapter now has that position. New links need a live
chapter. Board text never enters `manuscriptProjection`, so word counts,
progress, the reader and print exclude it, and board changes add no activity.

**Native DOM and SVG, not React Flow.** The product plan proposed React Flow
as the canvas adapter. This ticket needs only absolutely placed cards, lines
and a pointer drag, so the board uses native DOM with an SVG overlay and adds
no dependency. Drag previews stay local, one `move-card` command is queued on
release, and Escape, pointer cancellation and lost capture restore the card.
Every pointer action has a keyboard equivalent: exact coordinates, step
buttons, list order buttons and labeled selects for connections. Ticket 24
may revisit a graph library for mind maps.

**The feature boundary avoids a cycle.** `brainstorming/content.ts` exposes
the model, schema, commands and transition check, which the book feature
embeds (as it does notes). `brainstorming/index.ts` exposes only the view and
its port types. The view receives chapter summaries and a command callback
from `writing-view` and never imports the book feature or storage.

Consequences: schema 1–8 books open with an empty board in memory and are
not rewritten until the next save. Older app versions refuse schema 9 books,
backups and transfers as newer, preserving them. Large boards grow every
snapshot save; this is acceptable for text cards at novel-planning scale.
