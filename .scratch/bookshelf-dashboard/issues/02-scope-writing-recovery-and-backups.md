# 02 — Keep writing, recovery, and backups bound to their book

**What to build:** Make every writing and recovery operation remain attached to the book the author opened, even when another tab opens or restores a different entry. Migrate these consumers to the expanded contract while keeping the existing app usable.

**Blocked by:** 01 — Introduce explicit book identity alongside existing storage.

**Status:** ready-for-agent

**Completed:** 2026-12-18

- [x] Bind writing sessions, repositories, picture operations, notifications, and editing ownership to a fixed local entry for their lifetime. Delayed saves and raw drafts retain their original book/chapter context.
- [x] Keep revision and generation checks transactional and scoped to that entry. Taking control of one book cannot revoke another book's writer; stale writers cannot resume saving after their generation changes.
- [x] Scope checkpoints, restore-point limits/retention, reminders, chapter recovery, storage upgrades, backup snapshots, transfers, and staged restoration to the selected entry.
- [x] Back up only the selected entry's associated authoring data, history, pictures, and settings. Preserve legacy cross-book safety records through their explicit recovery association without leaking them into unrelated entries or deleting them.
- [x] Actual restoration flushes pending work, preserves an exact safety copy, checks the reviewed revision/ownership again at activation, and changes only the selected entry's head. Failures preserve the saved book and unsaved work.
- [x] Commit rebuildable catalog summaries atomically with successful authoritative changes. Opening or taking ownership must not masquerade as an authoring edit; unknown historical edit dates remain unknown.
- [x] Preserve immutable picture collision checks and conservative reference-based cleanup across every stored entry, legacy dataset, recovery record, and stage. Unreadable references prevent unsafe reclamation.
- [x] Keep the existing UI's creation, backup, transfer, and recovery workflows working through compatibility selection until the bookshelf and additive import tickets replace their entry points.
- [x] Application and real IndexedDB tests exercise bound-entry operations, summary rollback, same-book competing claims, stale revision/generation rejection, interrupted restoration, quota faults, and unchanged unrelated entries. Do not mock the transactions being verified.
- [x] Update affected documentation and run relevant regression tests, formatter, lint/boundary checks, type checking, and production build.

## Comments

**2026-12-18** — Reviewed the entry-scoped adapters and IndexedDB tests from
`da853f4` and `1726b42` against [ADR 0028](../../../docs/adr/0028-entry-bound-authoring-and-recovery.md).
Creation now binds the committed entry before notifying other tabs. An empty
explicit entry ID cannot select the default book. Fresh restore previews
capture the saved book and editing control before confirmation, and recovery
buttons wait for refresh to finish. Schema-only upgrades retain the previous
edit time when known. The diagnostic download identifies its full scope.

Verification passed for 460 unit tests, 50 focused Chromium and Firefox tests,
formatting, lint, dependency boundaries, TypeScript and the production build.
