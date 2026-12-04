# 06: Download and restore a full book backup

**What to build:** Download a portable full-book backup and restore a validated package while preserving the current book if restoration fails or is interrupted.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

**Completed:** 2026-12-04

- [x] Export an immutable snapshot in a versioned package with manifests, hashes, and all supported authoring records, referenced media, trash, and retained recovery data; omit disposable caches and session ownership.
- [x] Validate versions, unique IDs, references, hashes, archive paths, entry counts, expanded sizes, and required assets before activation; reject corrupt or unsupported packages without partial import.
- [x] Capture and pin current state before restoration, stage the incoming dataset, recheck the active revision, and switch the active pointer atomically; intervening edits require renewed preservation.
- [x] Recover safely from interruption at each stage, keep the prior dataset recoverable, and retain the original book and incoming package when capacity is insufficient.
- [x] Provide backup download and restore preview/error flows, including restoration on a fresh installation; explain that a download request does not prove durable external storage.
- [x] Round-trip fixtures preserve text, formatting, stable identities, media hashes, notes, brainstorming, goals/history, preferences, and recovery records supported by the current schema.
- [x] Exercise corrupt/truncated/future packages, unsafe paths, failed writes, and interrupted staging in actual Chrome/Firefox storage; later feature slices extend this contract with their own records.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented full packages for the production writing schema, additive database version 3, pinned safety copies, staged restoration, atomic pointer activation and stale-writer fencing. See docs/adr/0005-portable-backups-and-staged-restore.md and docs/reviews/ticket-06.md for preservation rules, format limits and review evidence. Later feature slices extend the package for newly persisted records; experimental media and notes remain separate.

Verification: 48 unit tests, 116 Chromium/Firefox browser checks and 4 production offline checks passed. Formatter, lint/boundaries, strict TypeScript, coverage gates and production build passed. Combined overall line coverage is 95.59%; critical coverage is 96.23% lines, 99.40% functions and 90.93% branches. The standards review concurrency finding was reproduced, fixed and independently confirmed resolved; the spec review found no gaps.
