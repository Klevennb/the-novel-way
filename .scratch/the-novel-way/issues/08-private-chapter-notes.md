# 08: Keep private chapter notes

**What to build:** Write and edit author-only notes beside a chapter without adding that material to the manuscript or its word count.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

- [ ] Create, edit, and remove plain-text chapter notes with optional titles and stable note/chapter identities; retain entered content when saving fails.
- [ ] Persist note changes through the application transaction boundary and restore them accurately after closing and reopening the book.
- [ ] Keep note bodies, titles, and attachment context outside reader-facing projections and manuscript word counts.
- [ ] Provide a keyboard-accessible notes panel with meaningful empty, saving, and failure states.
- [ ] Add persistence and privacy assertions plus an end-to-end create/edit/reopen journey; extend full-backup round trips when that capability is present.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
