# 23: Organize ideas on a board or list

**What to build:** Develop book ideas as movable cards with connections and chapter links, using either a spatial board or an equivalent keyboard-accessible list.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

- [ ] Maintain one idea board per book with character, place, scene, and loose-idea cards containing stable IDs, titles, bodies, and saved positions.
- [ ] Create/edit/remove labeled connections between valid card endpoints and link cards to stable chapter identities; chapter reordering never breaks links.
- [ ] Offer board and list views with keyboard equivalents for every pointer/drag operation and meaningful empty/save/failure states.
- [ ] Delete cards/connections reversibly, retaining affected endpoints, links, and ordering context for restoration; unavailable chapter targets are explicit rather than silently relinked.
- [ ] Persist through application commands, validate external/persisted graph references, and keep card text out of manuscript counts and reader projections.
- [ ] Test editing, movement, connections, stable chapter links, deletion/restoration, save failure, reopen, keyboard-only operation, and available backup/transfer round trips.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
