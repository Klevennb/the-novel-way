# 27: Handle storage pressure, migrations, and application updates safely

**What to build:** Understand storage limitations and keep the book recoverable through application updates, capacity failures, and schema upgrades.

**Blocked by:** 06: Download and restore a full book backup; 07: Reopen and write offline.

**Status:** ready-for-agent

- [ ] Request persistent browser storage where available, show supported capacity/persistence information, and explain that browser data can still be cleared and persistence is not a backup.
- [ ] Quota and capacity errors retain unsaved content, offer retry/recovery/backup actions, and never silently free space by discarding live authoring material.
- [ ] Keep database, document, backup, transfer, and word-count versions distinct; validate stored data and preserve unknown future versions for safe diagnostic/read-only recovery.
- [ ] Before any destructive migration, create and verify a safety copy while the old schema remains readable; copy/validate into staging and activate only after content and media references pass checks.
- [ ] Interrupted or failed migration reopens the preserved version read-only with backup/recovery actions, without blindly repeating a destructive conversion at every launch.
- [ ] Coordinate application cache updates with saving and schema readiness; no forced reload during unsaved editing, unsafe storage deletion, or activation of incompatible application/data versions.
- [ ] Document stable-origin requirements and explicit backup-transfer handling for host changes; exercise real-browser quota failures, denied/unsupported persistence, prior-version fixtures, interrupted upgrades, rollback, and safe offline updates.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
