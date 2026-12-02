# 06: Download and restore a full book backup

**What to build:** Download a portable full-book backup and restore a validated package while preserving the current book if restoration fails or is interrupted.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

- [ ] Export an immutable snapshot in a versioned package with manifests, hashes, and all supported authoring records, referenced media, trash, and retained recovery data; omit disposable caches and session ownership.
- [ ] Validate versions, unique IDs, references, hashes, archive paths, entry counts, expanded sizes, and required assets before activation; reject corrupt or unsupported packages without partial import.
- [ ] Capture and pin current state before restoration, stage the incoming dataset, recheck the active revision, and switch the active pointer atomically; intervening edits require renewed preservation.
- [ ] Recover safely from interruption at each stage, keep the prior dataset recoverable, and retain the original book and incoming package when capacity is insufficient.
- [ ] Provide backup download and restore preview/error flows, including restoration on a fresh installation; explain that a download request does not prove durable external storage.
- [ ] Round-trip fixtures preserve text, formatting, stable identities, media hashes, notes, brainstorming, goals/history, preferences, and recovery records supported by the current schema.
- [ ] Exercise corrupt/truncated/future packages, unsafe paths, failed writes, and interrupted staging in actual Chrome/Firefox storage; later feature slices extend this contract with their own records.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
