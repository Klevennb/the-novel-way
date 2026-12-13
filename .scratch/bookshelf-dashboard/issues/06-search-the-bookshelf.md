# 06 — Search the bookshelf

**What to build:** Find a novel quickly by typing its title or author into the bookshelf search bar, without opening or searching manuscripts.

**Blocked by:** 05 — Create and reopen multiple books.

**Status:** ready-for-agent

- [ ] Add an accessibly labeled header search field that filters catalog entries as the author types by title or author, with predictable case-insensitive matching.
- [ ] Preserve most-recently-opened ordering among matching books and keep Start New Novel first and available while filtering.
- [ ] An empty search shows all non-trashed books. A search with no matches shows a clear message and an easy way to clear the query.
- [ ] Announce result changes accessibly without moving focus or making keyboard navigation disruptive. Search and card controls remain usable on narrow screens.
- [ ] Refresh summaries after committed edits or relevant changes from another tab; title, author, counts, dates, filtering, and ordering must not depend on a full page reload.
- [ ] Filter validated summaries rather than reading manuscripts or image bytes for each keystroke. Search must not claim editing ownership or mutate book content.
- [ ] Unit and browser tests cover title/author matches, query clearing, no matches, accessible announcements, stable ordering, and changes arriving from another tab.
- [ ] Update relevant documentation and run formatter, lint/boundary checks, type checking, applicable tests, and production build.
