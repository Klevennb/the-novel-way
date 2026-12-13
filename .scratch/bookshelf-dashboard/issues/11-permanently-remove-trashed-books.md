# 11 — Permanently remove eligible trashed books

**What to build:** Explicitly remove a selected book permanently only after it has spent at least 30 days in Trash, without harming other books, shared pictures, covers, or preserved legacy records.

**Blocked by:** 09 — Customize covers and preserve them in backups; 10 — Move books to Trash and restore them.

**Status:** ready-for-agent

- [ ] Show permanent-removal eligibility in book Trash and require an explicit confirmation identifying the selected novel and the irreversible scope. Canceling changes nothing; no automatic deletion occurs.
- [ ] Recheck the selected entry's trashed state, removal timestamp, and 30-day eligibility using the controlled current time inside the committing transaction. Reject races with restoration or other state changes.
- [ ] Fence open/stale writers and remove only the selected eligible local entry and data exclusively owned by it. Preserve recoverable unsaved drafts without allowing them to recreate the removed entry automatically.
- [ ] Apply the documented removal scope to its datasets, associated history/stages, and local settings. Preserve records associated with other entries or explicit legacy recovery, even when portable identities match.
- [ ] Retain shared picture and cover bytes while any other entry, legacy dataset, recovery record, or stage references them. Use existing grace/reference rules for reclamation and refuse unsafe cleanup when references are unreadable.
- [ ] Integrate custom covers with Trash restoration and deletion; restoring recovers the original cover, and deleting one copy cannot break another copy's cover or manuscript pictures.
- [ ] Failed transactions and quota/storage errors leave a valid, recoverable state. Late commands targeting a removed entry yield an actionable missing-entry state rather than retargeting another book.
- [ ] Real persistence and cross-tab tests cover just-before/at/after retention boundaries, canceled confirmation, restore/delete races, failed deletion, shared assets, independent imported copies, corrupt references, and unchanged unrelated books.
- [ ] Update recovery/data-retention documentation and run formatter, lint/boundary checks, type checking, relevant tests, and production build.
