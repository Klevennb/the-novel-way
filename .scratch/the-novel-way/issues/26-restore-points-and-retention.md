# 26: Recover earlier work and manage retention

**What to build:** Browse and restore earlier book or chapter states, understand retention rules, and receive reminders to keep an external backup.

**Blocked by:** 06: Download and restore a full book backup; 10: Organize and recover chapters.

**Status:** ready-for-agent

**Completed:** 2026-12-11

- [x] Expose the plan's recommended retention defaults: checkpoint changed state every five minutes of active editing, retain the latest 20 automatic points plus one daily point for 30 days, and retain deleted material for 30 days. Document any justified policy adjustment explicitly.
- [x] Keep pre-restore, pre-replacement, and pre-migration safety points pinned until explicit removal, separately from rolling history; display retention and expiration behavior to the author.
- [x] Before restoring a chapter or book, preserve current state and use validated atomic restoration; chapter recovery records a current-day adjustment while whole-book restore reinstates its history.
- [x] Restore chapter notes, anchor states, media references, and ordering coherently; integrate recoverable board/map material when those features are present.
- [x] Deduplicate media across history and reclaim only assets proven unreachable from live content, trash, retained snapshots, and staging; storage pressure offers recovery/cleanup choices rather than silently evicting manuscript content.
- [x] Give a gentle backup reminder after a day with changes since the last backup, distinguish local restore points from external backups, and avoid claiming that a requested download proves a verified file.
- [x] Test retention/pinning with controlled clocks, no-change periods, interrupted checkpoints, failed recovery, structural activity, reference-safe cleanup, and full-backup/textual-transfer preservation of retained history.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented on `feat/26-restore-points-and-retention`. Book schema 12, backup
format 5 and transfer format 4; no database version change. Policy
adjustment (maintainer decision): deleted material is kept for at least 30
days, then removed permanently only when the author explicitly chooses to;
unused picture files likewise. Automatic restore points still expire on
their own. Pre-migration points are defined; ticket 27 creates them. See
[ADR 0024](../../../docs/adr/0024-restore-points-and-explicit-retention.md)
and [review and verification](../../../docs/reviews/ticket-26.md).
