# 08: Keep private chapter notes

**What to build:** Write and edit author-only notes beside a chapter without adding that material to the manuscript or its word count.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

**Completed:** 2026-12-04

- [x] Create, edit, and remove plain-text chapter notes with optional titles and stable note/chapter identities; retain entered content when saving fails.
- [x] Persist note changes through the application transaction boundary and restore them accurately after closing and reopening the book.
- [x] Keep note bodies, titles, and attachment context outside reader-facing projections and manuscript word counts.
- [x] Provide a keyboard-accessible notes panel with meaningful empty, saving, and failure states.
- [x] Add persistence and privacy assertions plus an end-to-end create/edit/reopen journey; extend full-backup round trips when that capability is present.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented book schema 2 chapter notes, shared fenced autosave/retry/recovery, keyboard-accessible presentation, session removal undo, explicit manuscript projections and full-backup compatibility. Existing schema-1 books load without storage rewrites; old backups and interrupted restores remain usable. Unknown/malformed records preserve recovery payloads. Rejected note input also has a raw recovery buffer and accurate save/navigation guards. See docs/adr/0007-private-chapter-notes.md and docs/reviews/ticket-08.md.

Final verification: 57 unit tests, 136 Chromium/Firefox browser checks and 20 production offline checks passed. Formatter, lint/boundaries, strict TypeScript, coverage gates and production build passed. Overall line coverage is 91.05%; critical coverage is 91.99% lines, 96.58% functions and 91.64% branches. Notes have 100% lines/functions and 94.23% branches. Standards review: 2 findings resolved, none remaining. Spec review: 2 findings resolved, none remaining. Existing experiment-bundle size warning remains. JSON transfer and persistent trash are later capabilities; available backup/recovery/offline journeys include notes.
