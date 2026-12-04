# Ticket 06 implementation review

Reviewed against `1da899e01ad012fb0620288bc0dbef64a36e7643` on December 4, 2026. Scope: [full-book backup and restore](../../.scratch/the-novel-way/issues/06-full-book-backup-and-restore.md). The code-review skill ran independent standards and spec reviews.

## Standards

**High — concurrent staging could poison retained recovery history.** The second staging transaction rechecked the saved book/control but initially omitted recovery identity/count admission. Two concurrent requests could both pass their first admission, then stage conflicting recovery IDs. A subsequent full snapshot failed, preventing portable backup download. This violated AGENTS.md sections 8 and 9 and ADR 0005. The reviewer reproduced it using public APIs and real Chromium IndexedDB.

**Resolved:** history admission now repeats in the transaction that inserts the stage, accounting for committed safety copies and competing candidates. The regression was observed failing before the fix and passes in Chromium and Firefox: exactly one conflicting request succeeds, the active book remains unchanged, and portable snapshot export stays available. The standards reviewer confirmed the fix and found no remaining violations or baseline smells.

Standards: 1 finding resolved, 0 unresolved; worst original severity high.

## Spec

No spec findings. The review confirmed immutable versioned packages, hashes and strict archive/schema validation, committed safety copies, durable staging, revision/ownership rechecks, atomic pointer activation, prior-state retention, stale-writer fencing, fresh-install preview/restore, and failure/cross-browser/quota coverage. No scope creep identified.

The package includes all supported production writing data. Disposable phase-0 notes/media are separate databases under ADR 0003. Later production features extend the backup contract with their persisted records and fixtures; missing picture assets are rejected instead of exported incompletely.

Spec: 0 findings.

## Verification notes

The first full browser run found four existing navigation-harness failures. The reused Vite server served a timestamped repository module to the app and a separate bare-URL module to tests that patch its prototype. A fresh-server run passed those assertions unchanged. Final full verification uses a fresh server with application source held unchanged.

A boundary regression also exposed admission of a maximum-size recovery history: fresh installations unnecessarily reserved an extra record. The fixed workflow restores all 254 allowed recovery records; existing installations reserve space for their safety history without pruning content.

Firefox's sandboxed tab subprocess initially failed before page creation. Chrome/Firefox verification runs outside that subprocess restriction. Native Chromium quota enforcement is tested separately from injected transaction failures. Production offline coverage includes full backup download, preview, activation and preserved text after restore; offline application startup remains ticket 07.

## Final verification

- Formatter/style check, ESLint/import-boundary/runtime-cycle checks and strict TypeScript passed.
- All 48 unit tests passed across 9 files. Package checks include same-length payload tampering that can only fail its SHA-256 check, malformed/future data, missing assets, duplicate/unsafe paths, truncation, entry/expanded-size limits and dishonest deflate sizes.
- All 116 full browser checks passed in Chromium and Firefox with a fresh server. New journeys cover cross-browser transfer in both directions, fresh installation, retained and interrupted restores, maximum recovery history, stale writers/revisions, concurrent restore identity conflicts and quota/transaction rollback.
- Combined coverage gates passed: 95.59% overall lines; critical manuscript/book/recovery/persistence code 96.23% lines, 99.40% functions and 90.93% branches. The browser backup repository has 95% line coverage. Pure package/domain code uses unit coverage; adapters use actual-browser coverage.
- The production build passed. Its existing large experiment-bundle warning remains.
- All 4 final production offline checks passed across both browsers, including backup download, preview and restoration while offline.

No tests were weakened or skipped. Both review and fresh-install boundary regressions failed before their fixes. The final full browser run held application source unchanged. Ticket 06 is complete for the supported production writing schema; later feature slices extend the package with their persisted records and preservation fixtures.
