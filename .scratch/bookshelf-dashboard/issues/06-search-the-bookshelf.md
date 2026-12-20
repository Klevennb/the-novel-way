# 06 — Search the bookshelf

**What to build:** Find a novel quickly by typing its title or author into the bookshelf search bar, without opening or searching manuscripts.

**Blocked by:** 05 — Create and reopen multiple books.

**Status:** ready-for-agent

**Completed:** 2026-12-19

- [x] Add an accessibly labeled header search field that filters catalog entries as the author types by title or author, with predictable case-insensitive matching.
- [x] Preserve most-recently-opened ordering among matching books and keep Start New Novel first and available while filtering.
- [x] An empty search shows all non-trashed books. A search with no matches shows a clear message and an easy way to clear the query.
- [x] Announce result changes accessibly without moving focus or making keyboard navigation disruptive. Search and card controls remain usable on narrow screens.
- [x] Refresh summaries after committed edits or relevant changes from another tab; title, author, counts, dates, filtering, and ordering must not depend on a full page reload.
- [x] Filter validated summaries rather than reading manuscripts or image bytes for each keystroke. Search must not claim editing ownership or mutate book content.
- [x] Unit and browser tests cover title/author matches, query clearing, no matches, accessible announcements, stable ordering, and changes arriving from another tab.
- [x] Update relevant documentation and run formatter, lint/boundary checks, type checking, applicable tests, and production build.

## Comments

**2026-12-19** - Implemented on `feat/06-search-the-bookshelf`.
[ADR 0032](../../../docs/adr/0032-bookshelf-search.md) covers in-memory
matching of loaded summaries, folding rules (case, NFKC and whitespace;
accents stay significant), announcements and cross-tab refresh. Opening a
book now publishes a change so other shelves reorder promptly. Cards keep
their cover tone while filtering. As the spec defines, cards do not show
the author, so an author match is not explained on the card itself.

Formatting, lint, boundaries, type checking, all 468 unit tests and the
production build passed. All four new search journeys passed in Chromium
and Firefox, as did the bookshelf, multiple-book, entry, migration, tab,
storage-conflict, writing, notes and backup-flow specs (95 of 96). The
smoke gate and the production offline startup spec passed. The one failure,
`chapter-notes` "a secondary tab reads notes..." in Firefox, also fails on
`main`: `clock.pauseAt(new Date())` races the installed browser clock.
Full release and stress suites were not run.
