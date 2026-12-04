# 07: Reopen and write offline

**What to build:** After successful offline preparation, reopen a saved book and continue writing without a network connection.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

**Completed:** 2026-12-04

- [x] Expose preparation progress, success, and actionable failure states; distinguish first-load network requirements from an already prepared offline application.
- [x] Cache versioned application assets and required local fonts, dependencies, and worker resources; core writing makes no third-party service requests.
- [x] A production build reopens an existing book offline, loads required navigation routes, accepts edits, commits them, and reopens those edits successfully in Chrome and Firefox.
- [x] Partial cache preparation or missing assets produces an actionable state without modifying book storage.
- [x] Installing an available application update does not force reload during unsaved editing; coordinate richer migration/update recovery with the later storage-safety ticket.
- [x] Add production-browser offline journeys and require each later feature to include its new assets and routes in offline verification.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented complete-build, integrity-checked versioned asset caches, preparation/retry states, bounded startup repair with independent recovery HTML, and updates that wait for existing tabs to close. Book storage is untouched by this boundary. See docs/adr/0006-versioned-offline-assets.md and docs/reviews/ticket-07.md. Later features must extend offline route/resource and applicable backup/transfer/recovery journeys. No new persisted book data was introduced; offline backup download and restoration remain verified.

Verification: 48 unit tests, 116 Chromium/Firefox browser regressions and 20 production offline checks passed, including full browser restarts with the HTTP server stopped, editing/saving/reopening, navigation/PDF resources, preparation failures, evicted HTML/JavaScript, stalled repair and waiting updates with unsaved drafts. Formatter, lint/boundaries, strict TypeScript, coverage gates and production build passed. Combined line coverage: 90.34% overall and 91.24% critical; critical functions 96.53%, branches 90.93%. Standards review: 3 findings resolved, none remaining. Spec review: 1 finding resolved, none remaining. The existing experiment-bundle size warning remains.
