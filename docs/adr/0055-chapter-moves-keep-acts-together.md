# Chapter moves keep acts together

Accepted December 30, 2026 for writing page ticket 06 (critique F23–F26).
Amends [ADR 0009](0009-chapter-organization-and-trash.md).

## Context

ADR 0009 made manuscript order authoritative and let act memberships
interleave. In practice that meant any move could split an act: moving the
first chapter of Act II to the top of a three-act book gave Act II, Act I,
Act II, Act III, in the chapter switcher, the reader's contents and print.
New chapters went to the end of the book in no act, so a chapter created in
Act I landed after Act III. Remove chapter acted at once and kept focus, so
a second press removed another chapter.

## Decision

Moves keep each act one unbroken run of chapters:

- **Move up or down** swaps with the neighbouring chapter when both are in
  the same act (or both in none). When the neighbour is in another act, or
  in none, the step crosses that boundary instead: the chapter joins the
  neighbour's act and keeps its place. The next step changes the order.
- **Dragging** onto a chapter is one command, `move-to`: the dragged chapter
  takes the target's place and its act.
- **Create** inserts after the current chapter and joins its act. With no
  current chapter, it appends in no act, as before. The new chapter opens
  with focus in its text.

Each move announces the chapter's new position and act in a polite live
region. When the pressed move button becomes disabled at the top or bottom,
focus moves to the opposite one.

Remove chapter names the chapter in its label. After a removal, focus moves
to **Undo removal**, which restores the chapter from trash at its preserved
index and act (the existing restore command) and reopens it.

## Consequences

- No schema or validation change. Books whose acts already interleave stay
  valid and open as they are. Moves from then on never make them worse:
  each step joins a neighbour's act or swaps within one.
- Choosing an act in **Chapter act** still changes membership only, without
  moving the chapter, so it can still interleave acts. Moving the chapter to
  the act's end would be the matching rule; it is left for a later change.
- Moves and creation still add no writing activity, and remove and restore
  record the same labeled adjustments as before.
