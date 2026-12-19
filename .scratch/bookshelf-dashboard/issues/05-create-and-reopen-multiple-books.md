# 05 — Create and reopen multiple books

**What to build:** Start additional novels from the bookshelf without replacing existing work, then return to each book's last edited chapter. Different books can be edited independently in separate tabs.

**Blocked by:** 04 — Make the bookshelf the homepage.

**Status:** ready-for-agent

**Completed:** 2026-12-19

- [x] Keep the same-sized Start New Novel tile first in the grid for both empty and populated libraries. It opens a dedicated setup page with a safe return to the bookshelf.
- [x] Require only a title; default to one blank chapter. Reuse optional author, existing outline templates, and optional writing-goal validation without adding cover requirements to creation.
- [x] Retain unfinished setup through supported reloads and preserve live fields on storage failure. Prevent repeated submission from creating accidental duplicates while allowing separate concurrent creation requests to add distinct entries.
- [x] Atomically save each new book and its catalog entry, then open its first chapter. A failure retains setup and leaves existing books unchanged; no partial card is published.
- [x] Replace the old start-another-book replacement entry point with additive creation. Actual book restoration retains its safety-copy requirements.
- [x] Persist last-edited chapter per entry separately from reading position. Reopening resumes that chapter; a removed chapter falls back to a valid chapter or the existing no-chapters state without retargeting unsaved work.
- [x] Sort book cards by most recently opened with deterministic tie handling, keeping the creation tile first. Opening, editing, and reopening update their distinct metadata correctly.
- [x] Browser journeys create two books, edit different chapters, reload/reopen both, and confirm preservation of notes, brainstorming, pictures, goals, and settings.
- [x] Real cross-tab tests prove independent edits to different books, one editable owner per same book, ownership takeover, and rejection of stale saves. Use failure injection to verify unsaved-draft recovery and unchanged other entries.
- [x] Add the setup page to offline delivery as part of this ticket. Update documentation and run formatter, lint/boundary checks, type checking, relevant tests, and production build.

## Comments

**2026-12-19** - Implemented on `feat/05-create-and-reopen-multiple-books`.
[ADR 0031](../../../docs/adr/0031-additive-creation.md) covers additive
creation and local chapter resume. Review follow-up added shelf refresh on
return, deterministic tie and removed-chapter tests, and avoided extra
chapter copies while editing.

Formatting, lint, boundaries, type checking, all 461 unit tests and the
production build passed. The final run passed 60 focused Chromium and
Firefox tests, including concurrent creation, quota rollback, takeover and
rejection of a delayed save. Both production offline journeys passed, as
did cross-browser backup restoration and the blank-template release journey
from Chromium. Full release and stress suites were not run.
