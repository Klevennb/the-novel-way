# 02 — Keep writing, recovery, and backups bound to their book

**What to build:** Make every writing and recovery operation remain attached to the book the author opened, even when another tab opens or restores a different entry. Migrate these consumers to the expanded contract while keeping the existing app usable.

**Blocked by:** 01 — Introduce explicit book identity alongside existing storage.

**Status:** ready-for-agent

- [ ] Bind writing sessions, repositories, picture operations, notifications, and editing ownership to a fixed local entry for their lifetime. Delayed saves and raw drafts retain their original book/chapter context.
- [ ] Keep revision and generation checks transactional and scoped to that entry. Taking control of one book cannot revoke another book's writer; stale writers cannot resume saving after their generation changes.
- [ ] Scope checkpoints, restore-point limits/retention, reminders, chapter recovery, storage upgrades, backup snapshots, transfers, and staged restoration to the selected entry.
- [ ] Back up only the selected entry's associated authoring data, history, pictures, and settings. Preserve legacy cross-book safety records through their explicit recovery association without leaking them into unrelated entries or deleting them.
- [ ] Actual restoration flushes pending work, preserves an exact safety copy, checks the reviewed revision/ownership again at activation, and changes only the selected entry's head. Failures preserve the saved book and unsaved work.
- [ ] Commit rebuildable catalog summaries atomically with successful authoritative changes. Opening or taking ownership must not masquerade as an authoring edit; unknown historical edit dates remain unknown.
- [ ] Preserve immutable picture collision checks and conservative reference-based cleanup across every stored entry, legacy dataset, recovery record, and stage. Unreadable references prevent unsafe reclamation.
- [ ] Keep the existing UI's creation, backup, transfer, and recovery workflows working through compatibility selection until the bookshelf and additive import tickets replace their entry points.
- [ ] Application and real IndexedDB tests exercise bound-entry operations, summary rollback, same-book competing claims, stale revision/generation rejection, interrupted restoration, quota faults, and unchanged unrelated entries. Do not mock the transactions being verified.
- [ ] Update affected documentation and run relevant regression tests, formatter, lint/boundary checks, type checking, and production build.
