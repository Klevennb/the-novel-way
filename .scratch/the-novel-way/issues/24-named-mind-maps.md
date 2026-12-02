# 24: Explore ideas in named mind maps

**What to build:** Create multiple independent named mind maps and explore ordered branches through a visual map or accessible outline.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

- [ ] Create, rename, and reopen multiple maps, each with a central topic and stable, independently stored node identities; map nodes are distinct from idea-board cards.
- [ ] Add, rename, edit, move/reparent, collapse/expand branches, pan/zoom, and preserve sibling order and viewport state.
- [ ] Validate that each map is one coherent tree, with parents in the same map and no cycles; reject invalid moves without partially updating the tree.
- [ ] Provide a keyboard-accessible outline supporting the same meaningful operations as the canvas, with appropriate focus and empty/error states.
- [ ] Retain deleted maps/subtrees for recovery with descendants, ordering, chapter links, and layout state; restoring them preserves relationships and independent identities.
- [ ] Test tree invariants, illegal reparenting, deep/empty states, subtree deletion/restoration, save/reopen, failure preservation, and keyboard operations. Extend available backup/transfer codecs without contributing brainstorming text to word counts.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
