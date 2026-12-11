# 25: Copy a mind-map node to the idea board

**What to build:** Explicitly copy a mind-map idea into a new idea-board card while keeping the source node and destination card independent.

**Blocked by:** 23: Organize ideas on a board or list; 24: Explore ideas in named mind maps.

**Status:** ready-for-agent

**Completed:** 2026-12-11

- [x] Offer an accessible Copy to idea board action for a selected node and create a new card from its title/body and valid chapter links.
- [x] Assign a new stable card identity, preserve the source node unchanged, and present the created card in board/list views.
- [x] Subsequent edits, movement, deletion, and restoration of either item never synchronize to or remove the other.
- [x] On failure, retain the source node, report the error, and avoid a partially created card; retrying the same in-flight action does not accidentally duplicate the result.
- [x] Test successful copy, independent editing, stable links, failed/retried creation, keyboard use, reopen, and available backup/transfer round trips.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented on `feat/25-copy-map-node-to-board`. Copying uses the existing
fenced save queue; no schema changes. See [review and verification](../../../../docs/reviews/ticket-25.md).
All 357 unit/integration tests, 189 Chromium browser checks, five targeted
Firefox journeys and two production offline restart checks pass. Combined
coverage gate passes. Repository-wide formatting still flags 55 untouched files;
all ticket changes are formatted.
