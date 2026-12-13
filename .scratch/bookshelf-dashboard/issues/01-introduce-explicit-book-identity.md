# 01 — Introduce explicit book identity alongside existing storage

**What to build:** Preserve the existing single-book experience while adding the storage and application contracts needed to address independent local library entries safely. This is the expansion step of the compatibility refactor; multiple-book UI is not enabled yet.

**Blocked by:** None — can start immediately.

**Status:** ready-for-agent

**Completed:** 2026-12-12

- [x] Record the library identity and storage decision in an ADR. Explicitly supersede the single-active-book assumptions of the starting-template and verified-book-replacement decisions without weakening protection for actual restoration.
- [x] Distinguish a stable local library-entry identity from the portable book identity. Specify entry-scoped heads, ownership, stages, history, presentation settings, summaries, and backup reminders, including independent copies of the same portable book.
- [x] Expose a small validated application/persistence contract alongside existing interfaces. Keep domain logic independent of the UI and browser storage.
- [x] Add storage through an additive, transactional, idempotent migration. Register the current book exactly once without rewriting its raw content, picture references, or revision.
- [x] Retain earlier replaced datasets, safety records, and interrupted stages with explicit legacy associations. Do not turn every historical dataset into a bookshelf entry or silently discard unknown records.
- [x] Keep compatibility entry points resolving the same authoritative data while consumers migrate in tickets 02 and 03; prevent divergent heads or ownership records.
- [x] Preserve explicit content-schema upgrades. Fence incompatible old app tabs before new-layout writes and update storage/offline compatibility checks for any version change introduced here.
- [x] Real IndexedDB tests cover supported legacy layouts, empty installations, repeated opening, transaction interruption, quota failure, and original-data preservation. The existing app still opens and saves normally.
- [x] Update architecture, data-model, and glossary documentation for the new contracts, distinguishing available behavior from planned UI. Relevant tests, lint, type checking, and production build pass.

## Comments

**2026-12-12, implementation:** Database 7 adds `library` and `associations`
([ADR 0027](../../../docs/adr/0027-local-library-entries.md)). The migrated or
first-created entry keeps `storageKey: "active"`, so compatibility entry points
and the library resolve the same head and control rows. Retained records are
associated with that entry or marked explicit legacy (`other-book`,
`unreadable`, `no-current-book`) without rewriting a payload. The pure contract
is in `src/features/library/`. `BrowserBookLibrary` is the read-only adapter.
Entry-scoped reader/print keys, backup reminders and catalog summaries are
specified but left to tickets 02–03.

Known limits: the quota test injects a `QuotaExceededError` inside the real
upgrade transaction, because Chromium's quota override did not stop the
migration's small writes. Unknown recovery records still block history and
staging, which is unchanged pre-existing behavior.
