# 04: Write, save, and reopen a first chapter

**What to build:** Create a minimal active book, write chapter text, see reliable save status, and reopen the committed text after restarting the browser.

**Blocked by:** 01: Validate editor fidelity and note anchors; 03: Validate transactional browser storage.

**Status:** ready-for-agent

- [ ] Create one minimal book and chapter atomically with stable identifiers, distinct database/document/count versions, validated canonical content, and a reporting timezone fixed at creation.
- [ ] Show unsaved, saving, saved, and failed states accurately; serialize expected-revision writes and retain the latest in-memory buffer on failure with retry and recovery-download actions.
- [ ] Commit dated, uniquely identified word-count activity with chapter content; retries are idempotent and queued edits spanning midnight retain their original dates.
- [ ] Implement one tested Unicode-aware word counter covering apostrophes, hyphens, numerals, non-Latin scripts, and emoji; domain counts exclude author-only material and metadata.
- [ ] Reopening after saved status restores the latest committed revision; unsupported stored content remains preserved and recoverable rather than converted into an empty document.
- [ ] Keep domain/application logic independent of React and browser storage, use explicit persistence boundaries, and provide actionable errors without logging manuscript contents.
- [ ] Establish strict TypeScript, formatting, lint/import-boundary checks, deterministic unit/integration tests, Chrome/Firefox journeys, coverage gates, reproducible builds, and documented working development commands.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
