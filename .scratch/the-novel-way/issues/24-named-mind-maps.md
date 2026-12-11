# 24: Explore ideas in named mind maps

**What to build:** Create multiple independent named mind maps and explore ordered branches through a visual map or accessible outline.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

**Completed:** 2026-12-10

- [x] Create, rename, and reopen multiple maps, each with a central topic and stable, independently stored node identities; map nodes are distinct from idea-board cards.
- [x] Add, rename, edit, move/reparent, collapse/expand branches, pan/zoom, and preserve sibling order and viewport state.
- [x] Validate that each map is one coherent tree, with parents in the same map and no cycles; reject invalid moves without partially updating the tree.
- [x] Provide a keyboard-accessible outline supporting the same meaningful operations as the canvas, with appropriate focus and empty/error states.
- [x] Retain deleted maps/subtrees for recovery with descendants, ordering, chapter links, and layout state; restoring them preserves relationships and independent identities.
- [x] Test tree invariants, illegal reparenting, deep/empty states, subtree deletion/restoration, save/reopen, failure preservation, and keyboard operations. Extend available backup/transfer codecs without contributing brainstorming text to word counts.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

### Implementation plan — December 10, 2026

Follow ticket 23's pattern (ADR 0021): the maps are part of the book snapshot, saved by the existing `WritingSession` queue and fenced transaction, with pure model, commands and transition checks in `src/features/brainstorming/` and a view behind injected ports.

- **Model (book schema 11 adds `mindMaps`).** `{ maps, mapTrash }`. A map is `{ id, name, nodes, viewport, nodeTrash }`. A node is `{ id, parentId, title, body, collapsed, chapterIds }`; exactly one live node per map has `parentId: null` (the central topic). Sibling order is the order of `nodes` filtered by parent. `viewport` is `{ x, y, zoom }` in whole units. `nodeTrash` entries hold a removed branch `{ nodes, index, removedAt }` (branch root first, keeping its original parent and sibling index). `mapTrash` entries are `{ map, index, removedAt }`. Map identities are unique; node identities are unique across every map, live or removed, and never equal an idea-card identity.
- **Validation.** Each map is one tree: one root, every parent a live node of the same map, every node reachable from the root (no cycles). Removed branches are trees whose root's parent is known in the same map. Chapter links resolve to live or trashed chapters. Invalid stored data keeps the book in recovery.
- **Commands.** Create/rename/remove/restore map; add/edit/move (reparent and reorder with a sibling index)/collapse/remove/restore node; link/unlink chapter; set viewport. Commands are immutable, validate the complete result and throw without change when refused (moving the root, onto itself or a descendant, or into another map). Restoring a branch whose parent is removed names the node to restore first.
- **Transition check** inside the save transaction: committed maps and nodes cannot disappear; trash entries are immutable; restored entities return unchanged.
- **Presentation.** A **Mind maps** section on the writing page: map chooser, new-map and rename forms, a canvas (automatic tree layout, SVG branches, pan by drag/buttons, zoom by buttons, drag a node onto another to reparent, Escape cancels) and an outline (`role="tree"` with arrow-key navigation, Alt+arrows to move, and the same operations through a selected-node panel). Unsubmitted text joins unsafe-work guards and recovery downloads. Native DOM/SVG; no dependency.
- **Transport.** Backups accept schema 11; JSON transfers accept 8–11 and export 11. Mind-map text never enters projections or counts.
- **Tests.** Unit tests for invariants, illegal moves, deep and empty maps, branch/map removal and restoration, transitions, schema normalization and codec round trips; browser tests for keyboard and pointer journeys, failure and reopen; offline journey.

### Implementation complete — December 10, 2026

Implemented as planned using native DOM and SVG, with no new dependency. Book schema 11 embeds `mindMaps`. Results, the unexplained intermittent Chromium offline-update failure and the limitations are recorded in `docs/reviews/ticket-24.md`. Decision: `docs/adr/0023-named-mind-maps-in-book-snapshot.md`.
