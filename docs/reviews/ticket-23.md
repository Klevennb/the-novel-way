# Ticket 23 review

Reviewed December 10, 2026 against starting commit
`21c58de`. Spec: `.scratch/the-novel-way/issues/23-idea-board-and-list.md`.
Decision: [ADR 0021](../adr/0021-idea-board-in-book-snapshot.md).

## Changes

- Book schema 9 adds `ideaBoard` (cards, connections, card trash, connection
  trash) to the book snapshot. Schema 1–8 books normalize to an empty board
  in memory without rewriting storage. Omitted pictures are admitted in
  schemas 8 and 9. Graph references, unique identities and chapter links are
  validated with the book; invalid boards keep the stored book in recovery.
- `src/features/brainstorming/`: model and schema, immutable commands for
  every card, connection and chapter-link operation, persistent trash with
  suspended (`endpoint-removed`) and explicit connection removal, and the
  committed-snapshot transition check, which `validateWritingTransition`
  calls inside the fenced save transaction.
- `WritingSession.changeIdeaBoard` queues board commands through the
  existing save queue. Board changes add no activity and never enter
  manuscript projections, counts, the reader or print.
- The writing page mounts the board view: board and list presentations,
  add-card form, selected-card editor (text, kind, exact and step movement,
  list order, chapter links, removal), connection editor and board trash.
  Drag previews stay local and save once on release; Escape, pointer
  cancellation and lost capture restore the card. Unsubmitted board text
  joins the unsafe-work guard and the recovery download
  (`unprocessedIdeaBoard`), tagged with its book and card. Rendering failures
  are contained in the board section.
- Backup manifests accept schema 9. JSON transfers accept schemas 8 and 9,
  export 9, and compare the header with the raw book schema before
  normalization. Database, document, word-count, backup-format and
  transfer-format versions are unchanged.
- `scripts/merge-coverage.mjs` includes the board domain modules in the
  critical gate and, like the other domain modules, prefers their unit
  coverage over the browser's.

## Verification

- Unit: `tests/unit/idea-board.test.ts` (commands, no-ops, refusals, input
  immutability, shared endpoints restored in both orders, explicit
  connections, repeated cycles, clamped indices, identity collisions, graph
  and shape validation, transition preservation) and
  `tests/unit/idea-board-book.test.ts` (schema 9 defaults, schema 8
  normalization without writes, recovery for invalid graphs, session queue,
  interleaved prose and board saves, failure then retry, read-only refusal,
  stable chapter links through reorder/removal/restore, projections, backup
  and transfer round trips including retained copies, header mismatch). The
  shared rich fixture now carries a board, so every existing backup and
  transfer round trip covers it. Ten existing tests were updated for schema
  9; none were weakened. 310 unit tests pass. Board domain modules have
  100% line and function coverage.
- Browser (`tests/browser/idea-board.spec.ts`, Chromium and Firefox):
  keyboard-only lifecycle with reload, pointer drag and Escape cancellation,
  list view, links to removed and restored chapters, failed save with
  recovery download and retry, and read-only ownership preserving typed
  text. Firefox exposed refreshes resetting the chapter choice and dropping
  focus in the links list; both were fixed.
- Full development browser suite: 358 passed, 2 failed. Both failures
  were Firefox `reader-layout` checks (1024 and 1440 pixels). That spec
  passed 8/8 alone three times; reader code is unchanged. An earlier full run
  failed Firefox `fixed-reader` worker release, the intermittent failure
  already recorded for ticket 22. It passed 3/3 alone, with and without this
  change. Both are recorded as intermittent and not fixed here.
- Offline (production build, both browsers): 34 passed, including the new
  browser-restart journey with the server stopped. That journey first failed
  because of a wrong button name in the test; after the fix it passed in both
  browsers.
- Merged coverage gate passes: 95.23% lines overall; critical code 94.55%
  lines, 89.97% branches, 92.94% functions.
- Strict TypeScript, ESLint, feature boundaries and the production build pass.
  The existing large print-bundle warning remains. Changed files pass
  Prettier; the repository-wide check still reports existing CRLF line-ending
  warnings on Windows checkouts (74 files, down from 97).

## Limitations

- Restoring removed cards out of removal order brings all of them back, but
  the list order can differ from the original.
- Arrow keys do not move a focused card; keyboard movement uses the
  position fields and step buttons.
- No automated screen-reader check was run; labels, live regions, focus and
  the list description were checked through accessible-name queries.
