# Keep named mind maps in the book snapshot as validated trees

Accepted December 10, 2026 for ticket 24. Book schema 11 adds `mindMaps`.
Database version 6, document version 1, word-count version 1, backup formats
1–4 and transfer formats 1–3 are unchanged.

**Embedded, like the idea board.** ADR 0021 noted that separate stores might
suit mind maps. We kept them in the book snapshot anyway: map text is small at
novel-planning scale, and embedding means map commands use the same
`WritingSession` queue, ownership fencing and save transaction as everything
else. Backups, transfers, retained recovery copies and recovery downloads
carry the maps without new code paths. A separate store would need its own
fencing, its own backup and transfer handling and its own migration story,
and today that would solve no real problem.

**Each map is one tree stored as parent links.** A map has `{ id, name,
nodes, viewport, nodeTrash }`. A node has `{ id, parentId, title, body,
collapsed, chapterIds }`. Exactly one live node per map has `parentId: null`:
that node is the central topic. Sibling order is the order of the `nodes`
array filtered by parent, so moving a node changes only its parent and its
place among its siblings. We chose parent links over nested children because
they keep node identities flat: identities can be checked for uniqueness
across maps and against idea cards, and the copy-to-board workflow (ticket 25) can create an independent card without walking nested structures.
Validation walks breadth-first, without recursion, so deep maps are safe.

**The layout is derived; only layout state is saved.** Node positions come
from an automatic left-to-right tree layout and are never stored. Only the
author's choices are saved: which branches are collapsed, and the viewport
(whole-unit pan within ±20000 and zoom from 25% to 300%). Moving a node never
needs coordinates, so a node cannot be placed away from its branch. Pan and
zoom are saved when a gesture ends or a button is pressed, never on every
pointer event. In a read-only tab, panning and zooming apply only locally.

**Invalid moves are refused whole.** Commands are pure and immutable, and
each one validates the complete result before returning it. The central
topic cannot be moved or removed. A node cannot move under itself or one of
its descendants, under a removed node, or into another map. A refused
command throws and leaves the maps unchanged.

**Removal keeps whole branches recoverable.** Removing a node moves it and
all of its descendants into the map's `nodeTrash` as one entry: the branch
root comes first and keeps its original parent, and the entry records its
sibling index and removal time. Restoring the branch puts it back unchanged
under that parent, at its index clamped to the current siblings. If the
parent has since been removed too, the message names the branch to restore
first. Removing a map moves it, complete, into `mapTrash` with its list
index. Trash never expires. Inside the save transaction,
`validateMindMapsTransition` refuses any snapshot that drops a committed map
or node, changes a trash entry, restores something with different content,
or moves a node between maps.

**Chapter links follow identity**, as on the idea board. New links need a live
chapter. Links to chapters in trash are kept and shown as unavailable. Map
text never enters `manuscriptProjection`, so it is excluded from counts,
progress, the reader and print, and map changes add no writing activity.

**Native DOM and SVG again.** The canvas is a clipped viewport around a
transformed stage of node buttons, with SVG curves for branches. Dropping a
dragged node onto another node reparents it. Escape, pointer cancellation and
lost capture cancel the drag. The outline is a flat ARIA tree (`aria-level`,
`aria-setsize`, `aria-posinset`) with one tab stop. Arrow keys navigate,
expand and collapse; Alt with an arrow key moves a branch up, down, in or out;
Delete removes; Enter edits. The selected-node panel offers the same
operations as buttons and a labeled "Move branch under" select. React Flow is
still not needed.

Consequences: books with schemas 1–10 open with no maps in memory and are not
rewritten until the next save. Older app versions refuse schema 11 books,
backups and transfers as newer, so the newer data is preserved rather than
misread. Very large maps grow every snapshot save. Restoring branches out of
removal order can change sibling order, because each index is clamped to the
siblings present at the time.
