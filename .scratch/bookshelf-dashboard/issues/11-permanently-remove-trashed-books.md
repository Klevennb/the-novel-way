# 11 — Permanently remove eligible trashed books

**What to build:** Explicitly remove a selected book permanently only after it has spent at least 30 days in Trash, without harming other books, shared pictures, covers, or preserved legacy records.

**Blocked by:** 09 — Customize covers and preserve them in backups; 10 — Move books to Trash and restore them.

**Status:** ready-for-agent

**Completed:** 2026-12-21

- [x] Show permanent-removal eligibility in book Trash and require an explicit confirmation identifying the selected novel and the irreversible scope. Canceling changes nothing; no automatic deletion occurs.
- [x] Recheck the selected entry's trashed state, removal timestamp, and 30-day eligibility using the controlled current time inside the committing transaction. Reject races with restoration or other state changes.
- [x] Fence open/stale writers and remove only the selected eligible local entry and data exclusively owned by it. Preserve recoverable unsaved drafts without allowing them to recreate the removed entry automatically.
- [x] Apply the documented removal scope to its datasets, associated history/stages, and local settings. Preserve records associated with other entries or explicit legacy recovery, even when portable identities match.
- [x] Retain shared picture and cover bytes while any other entry, legacy dataset, recovery record, or stage references them. Use existing grace/reference rules for reclamation and refuse unsafe cleanup when references are unreadable.
- [x] Integrate custom covers with Trash restoration and deletion; restoring recovers the original cover, and deleting one copy cannot break another copy's cover or manuscript pictures.
- [x] Failed transactions and quota/storage errors leave a valid, recoverable state. Late commands targeting a removed entry yield an actionable missing-entry state rather than retargeting another book.
- [x] Real persistence and cross-tab tests cover just-before/at/after retention boundaries, canceled confirmation, restore/delete races, failed deletion, shared assets, independent imported copies, corrupt references, and unchanged unrelated books.
- [x] Update recovery/data-retention documentation and run formatter, lint/boundary checks, type checking, relevant tests, and production build.

## Comments

2026-12-21 (agent): Implemented; decision in ADR 0036. `BrowserBookTrash.remove`
rechecks the confirmed `trashedAt`, 30-day elapsed-time eligibility (injected
clock) and editing control inside one all-store transaction, then
`removeEntryData` deletes only entry-owned rows (catalog, head, control,
associated books/recovery/stages and their associations, entry-keyed
reading/print rows, the slot's bare-book-ID rows) and, after commit, its
backup reminders. No asset bytes are deleted; the existing reference-scanning
cleanup with its grace period remains the only reclaimer. An unreadable
association or a dataset shared with another head refuses removal.
`BookContext` now throws `BookMissingError` for an absent selected entry; book
pages show "This novel is not in your library" (this also replaces the generic
storage error for never-existing entry links; two existing assertions were
updated accordingly).

Verified: format, lint/boundaries, typecheck, 503 unit tests, production
build; `book-removal.spec.ts` (3) in Chromium and Firefox, plus book-trash,
entry-views, bookshelf, multiple-books, novel-import and book-cover specs in
both browsers (60 passed). Full Chromium behavior profile: 248 passed, 12
failed. Seven match the known failures on `main` (chapter-note-command-recovery,
fixed-reader, print-recovery ×2, reader-position ×2, reader-recovery); four
(multiple-books, passage-notes:114, writing-navigation:203, writing-tabs:89)
pass when rerun in isolation; one was book-removal reacting to a message edit
made mid-run and passes on rerun. Offline profile: 46 passed; the two
`offline-reader.spec.ts:5` failures reproduce identically on unmodified
`main`. The full Firefox behavior profile was not run.
