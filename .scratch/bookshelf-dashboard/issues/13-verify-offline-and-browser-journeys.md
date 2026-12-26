# 13 — Verify the complete dashboard offline and across browsers

**What to build:** Finish and verify the complete bookshelf experience as a local-first browser release, including production offline operation, safe upgrades, and documentation that matches the final behavior.

**Blocked by:** 12 — Match the bookshelf styling to the supplied screenshot.

**Status:** ready-for-agent

**Completed:** 2026-12-26

- [x] Verify production precaching, startup routes, build inputs, and storage-version compatibility for the bookshelf, setup, Trash, and every per-book view. No service-worker update may force unsafe reloads, discard data, or activate an incompatible app over existing storage.
- [x] Exercise upgrading existing installations with old tabs/caches, supported old book schemas, pictures, restore points, and interrupted stages. Preserve exact original content and require explicit content conversion where the existing upgrade decision requires it.
- [x] Run Chrome and Firefox journeys covering empty library, creation of multiple books, search, last-edited chapter, recency ordering, guarded return, custom covers, both import formats, duplicate copies, backup/restoration, Trash, and permanent removal.
- [x] Verify independent-book concurrent writing and same-book competing ownership, including failures and unsaved recovery. Confirm that history/settings/asset references never leak between independent copies sharing a portable identity.
- [x] Run production offline journeys for launch, create, write, return, switch, close/reopen, search, covers, file import, backup/recovery, and Trash. File-based core work must not require a network connection after offline preparation.
- [x] Inspect representative libraries for responsive rendering and input performance. Confirm searching and listing do not repeatedly parse all manuscript content or eagerly decode all full-resolution images; measure before adding optimizations.
- [x] Complete accessibility and visual inspection across desktop/narrow screens, keyboard operation, empty/error/recovery states, and the screenshot-based layout.
- [x] Synchronize README, architecture, persisted-data/migration documentation, glossary, user guide, recovery checklist, and relevant superseded ADR references with the delivered multi-book behavior.
- [x] Run formatter, lint/boundary checks, TypeScript, relevant unit/integration/browser suites, applicable offline suites, coverage, and production build. Maintain at least 80% line coverage for handwritten application code and 90% for critical domain/persistence logic without weakening meaningful assertions.
- [x] Record actual commands, results, inspected journeys, and any remaining limitations. Do not report unexecuted checks as passing; no required scope, temporary compatibility workaround, or placeholder remains unexplained.

## Comments

2026-12-26: [Release checks and limits](../../../docs/reviews/bookshelf-release.md).
All 72 production offline cases passed after fixing the worker's document
compatibility check and two test issues. The manual Firefox screen-reader
check after chapter-note import remains open under core ticket 28.
