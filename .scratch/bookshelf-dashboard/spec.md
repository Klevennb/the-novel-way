# Bookshelf dashboard: locked scope and implementation plan

**Status:** ready-for-agent
**Scope locked:** 2026-12-12
**Implementation:** Not started; this document plans the work.

## Problem and outcome

The app currently opens one active book, and starting another replaces it through a verified-backup flow. The author wants a homepage for keeping and reopening multiple independent novels without replacing existing work.

The new homepage is a clean, card-based bookshelf matching the supplied mockup. This is a change to book storage, recovery, and navigation as well as presentation. In engineering documentation, retain the canonical term **book**; the agreed dashboard labels use **novel**.

## Locked product scope

- Launching the app opens the bookshelf. Book links can still open a specific book directly.
- Use The Novel Way branding and the mockup's restrained layout: light background, upright pale cards, small color accents, and generous spacing. No physical shelves, wood textures, or heavy 3D effects.
- Keep a same-sized **Start New Novel** tile first in the responsive grid, including when the library is empty. Keep **Import novel** as a secondary action at the upper right.
- Search titles and author names as the author types. Do not search manuscript text.
- Order books by most recently opened, independently of the last-edited date shown on each card.
- Cards show a title, manuscript word count, optional word-goal percentage, and last-edited date. Counts exclude notes and brainstorming and reuse the canonical word-count implementation.
- Provide a default pale cover with a color accent. An optional custom cover can be added, changed, or removed in book settings; it is never required during creation.
- Clicking a card opens its writing workspace at the last chapter edited. Different books retain their own settings, goals, notes, pictures, brainstorming, reading position, and recovery history.
- **Start New Novel** opens a dedicated setup page. Require only a title. Default to one blank chapter; retain optional author, existing outline templates, and an optional writing goal. Successful creation adds the card and opens the first chapter.
- **Import novel** accepts full `.novelway` backups and existing JSON transfers. Imports add a book rather than replacing another book. JSON continues to omit picture files.
- If the incoming book already exists, offer **Open existing novel** or **Import as a separate copy**. Give separate copies a clear name such as `Title (imported copy)`. Restoring an existing book remains a separate explicit action.
- On upgrade, make the current book the first bookshelf entry without requiring export or re-import, preserving all its existing data.
- Add a consistent top-left **Bookshelf** navigation action. Flush pending writing before leaving; failed saves keep the editor and its unsaved work available with retry/recovery actions.
- A card menu offers **Move to Trash**. A separate book Trash view offers Restore. Permanent removal requires at least 30 days in Trash and explicit confirmation; no automatic deletion.
- Different books can be edited in separate browser tabs. For the same book, retain one editable owner at a time with revision and generation fencing.

## Current implementation and constraints

- `src/platform/browser/writing-database.ts` uses database version 6 and a global `heads[active]` dataset pointer plus `control[active]` editing ownership.
- `BrowserWritingRepository` and `BrowserBackupRepository` resolve that global pointer. Creation explicitly refuses a second book; backup activation switches the pointer.
- `src/app/writing.ts` composes setup, editing, recovery, replacement, transfers, checkpoints, and storage controls around the same active book. Reader, print, and progress entry points also need explicit book selection.
- Reading state and print layout already use portable book IDs. These keys must distinguish separately imported local copies even when their source identities match.
- Retained recovery data can include earlier replaced books and interrupted stages. Preserve it during migration; do not discard it or automatically present every historical dataset as a current bookshelf novel.
- Picture bytes are immutable shared assets. Cleanup already scans stored datasets, recovery records, and stages; extend that protection to the book catalog, book Trash, and covers.
- `/` currently hosts technical experiments. `vite.config.ts` builds it separately from writing, reader, print, and progress pages. Homepage work must also update build inputs, navigation, offline manifests, and affected tests.
- Reuse `EditingWorkspace`, `WritingSession`, canonical document validation/counting, starting templates, existing codecs, image inspection, staged activation, and save/navigation guards.
- Do not add a server, accounts, cloud synchronization, or another persistence library.

## Architecture decisions to implement

These are proposed implementation decisions, distinct from the locked product behavior above. Record the final choices in ADRs before changing storage.

1. Add a book-library feature with a small public application interface for listing, creating, opening, importing, trashing, and restoring local book entries. UI components receive application ports and never read IndexedDB directly.
2. Give each local library entry its own stable identity, separate from the portable book identity carried by backups. Use this identity to scope dataset heads, editing ownership, history, stages, reading/print state, last-edited chapter, and backup reminders. This permits independent imported copies without rewriting every manuscript identifier.
3. Bind writing and recovery adapters to an explicit library entry for their lifetime. Opening another book must never retarget an existing session, delayed save, recovery action, or raw draft. Never use a global last-opened value to decide where an existing tab saves.
4. Keep the canonical book snapshot authoritative. Maintain a validated, rebuildable catalog summary alongside committed saves, rather than parsing every manuscript and loading picture bytes to render the homepage. Update summary counts and last-edited metadata atomically with successful changes. Opening a book only updates last-opened metadata.
5. Add catalog and local presentation metadata through an additive database migration. Preserve legacy datasets and raw payloads. Seed the existing current book idempotently; preserve legacy recovery associations. Unsupported content remains recoverable and cannot block all other cards.
6. Keep existing explicit content-schema upgrade requirements. Automatically registering the existing book in the library does not authorize automatic conversion of its manuscript. Fence older app tabs before the new storage model becomes writable.
7. Store cover assets outside manuscript content. Reuse validated media processing where suitable and include covers in reachability checks. Full backups must preserve the custom cover; JSON transfers preserve its metadata with an explicit omitted-image state. Version those formats only where their contracts change, retaining old-file admission.
8. Keep backup/export operations scoped to one local entry, including only its associated history and settings. Preserve legacy cross-book safety records through an explicit legacy association rather than leaking them into unrelated books' histories or silently deleting them.
9. Reuse staged validation and atomic activation for adding an imported entry. Use a distinct command for restoring a selected existing entry with a pinned safety copy and revision/ownership checks. A failed import never exposes a partial card or changes another book.
10. Apply Trash and permanent-removal rules transactionally against the current entry state and clock. Fence existing writers on trash/removal so an old tab cannot recreate a trashed or deleted book. Resolve in-flight unsaved work before allowing removal; offer recovery without retargeting it.
11. Keep card percentages consistent with the existing absolute manuscript word target. Show rounded whole percentages capped at 100%, retaining the actual word count beyond the goal. Do not invent historical edit times when migrating; use an honest unavailable-date fallback where existing records cannot establish one.
12. Carry explicit book identity across writing, reader, print, progress, and their return links. A missing identity routes to the bookshelf; a missing, trashed, or unsupported entry offers an actionable state rather than silently opening a different book. Persist last-edited chapter separately from reading position and fall back safely if it was removed.

## Delivery sequence

Every step includes its relevant tests and preserves existing behavior until its replacements are available. Steps are implementation milestones, not separate product releases.

### 1. Establish the library contract and storage decision

**Depends on:** None.

- Define library-entry identity, catalog summaries, per-entry context, unavailable-entry states, and book Trash rules in the domain/application layer.
- Write an ADR replacing the single-active-book product constraint and refining editing ownership, copies, history, and migration behavior.
- Resolve the cover backup/transfer contract in a companion ADR. Update vocabulary to distinguish local entry identity from portable book identity.
- Identify all global active-pointer consumers, implicit book links, and browser keys before changing adapters.
- Unit-test ordering, search, goal summaries, chapter fallback, and 30-day eligibility using controlled clocks.

**Exit:** The storage and identity design accounts for two independent books, two copies of one imported book, and all retained legacy data.

### 2. Add safe multi-book persistence and migrate existing installations

**Depends on:** 1.

- Add the versioned catalog/per-entry pointers and ownership records. Seed the current book without changing its content, picture references, or revision.
- Scope writing repositories, editing notifications, checkpoint scheduling, recovery, reader/print stores, and backup reminders to local entries.
- Update catalog summaries in the same transaction as their authoritative changes. Preserve safe immutable session snapshots.
- Make creation atomic and permit additional books. Opening the bookshelf must not claim editing control.
- Preserve legacy raw records, interrupted stages, safety history, and diagnostics; make interrupted migration retryable and idempotent.
- Update storage-version compatibility and old-tab behavior before enabling new writes.
- Exercise real IndexedDB: existing versions, restart after interruption, concurrent creation, quota failures, independent saves, same-book takeover, and stale saves after trash/restore.

**Exit:** Two books can be saved and reopened independently, and old data remains accessible after migration or failure.

### 3. Deliver the homepage, creation page, and guarded navigation

**Depends on:** 2.

- Move the technical experiments to a dedicated development route and replace `/` with the bookshelf. Keep their disposable data separate.
- Add the responsive mockup-based card grid, title/author search, recency ordering, metadata, loading, empty, no-results, and error states.
- Keep the creation tile available during filtering, with a clear no-matches message when applicable.
- Reuse the starting-book form on a dedicated page, retaining setup drafts and failure recovery. Prevent duplicate submissions.
- Add explicit book context and the Bookshelf action throughout writing, reader, print, and progress. Preserve deep links and guarded navigation.
- Persist each book's last-edited chapter and restore it on opening. Preserve the originating book/chapter for raw unsaved drafts.
- Verify keyboard navigation, visible focus, accessible card names, separate card-menu controls, responsive layouts, and search announcements.

**Exit:** Empty library -> create -> write -> bookshelf -> reopen works, and a save failure prevents unsafe navigation.

### 4. Add imports and book-scoped backup/restoration

**Depends on:** 2 and 3.

- Add the secondary import action and preview using existing bounded `.novelway` and JSON decoders.
- Detect matching portable identities across local entries, including Trash. Offer opening the existing entry or importing an independent named copy; a trashed match requires restoration before opening.
- Scope incoming history, settings, and asset references to the new local entry. Preserve immutable-asset collision checks; reject conflicts without overwriting bytes.
- Publish an imported card only after complete validation and activation. Report omitted pictures clearly using the existing transfer summary.
- Keep in-place restore separate and protected by the selected book's safety-copy, revision, ownership, and unsaved-draft checks.
- Replace the old start-another-book replacement UI with additive creation/import. Retain preservation requirements for actual restoration.
- Test malformed files, unsupported versions, duplicate identities, independent imported copies, quota faults, interrupted stages, and unaffected source/existing books.

**Exit:** Both formats add usable independent books; restoring one book cannot replace or contaminate another.

### 5. Add optional custom covers

**Depends on:** 3 and 4.

- Add upload/change/remove controls in book settings and show the chosen cover on its card.
- Validate images at the boundary; store stable references and accessible title-based fallback rendering. Default covers require no image upload.
- Extend full-backup/transfer codecs, summaries, reachability, and restoration to the agreed cover contract; accept existing files without covers.
- Test image failures, restart, removal, full-backup round trips, JSON omission, and shared-asset retention across copies and Trash.

**Exit:** Cover settings survive reopening and supported round trips without altering manuscript content.

### 6. Deliver book Trash and safe permanent removal

**Depends on:** 2 through 5.

- Add card-menu removal, a separate Trash view, Restore, and explicit permanent-removal confirmation after the minimum retention period.
- Preserve the full workspace and cover while trashed. Coordinate with open tabs and in-flight saves; all authoring entry points honor trashed state.
- Remove only the explicitly selected eligible entry and its exclusively owned data. Preserve assets referenced by other entries, retained legacy records, or stages.
- Retain conservative cleanup behavior when references are unreadable; never remove unrelated data to make space.
- Test eligibility boundaries, restart, restored copies, open writers, cancelled actions, failed transactions, and unrelated books/assets remaining intact.

**Exit:** A removed book can be restored completely; permanent deletion affects only eligible, confirmed data.

### 7. Verify offline delivery and complete documentation

**Depends on:** 3 through 6.

- Update offline precaching and compatibility checks for the homepage, setup, Trash, and per-book routes. Test existing installations with older tabs/caches.
- Run Chrome and Firefox journeys for multiple books, search, custom covers, independent tabs, conflicting tabs, imports/restores, migration, and Trash.
- Run production offline journeys for creation, writing, switching, reopening, and import/recovery without network access.
- Check representative libraries for responsive rendering; avoid parsing every manuscript or decoding every cover on each keystroke.
- Update README, architecture, data model, glossary, user guide, recovery checklist, and relevant superseded ADR references.
- Run formatter, lint/boundary checks, TypeScript, relevant unit/integration/browser tests, coverage, applicable offline tests, and production build. Report actual results and any remaining limitations.

**Exit:** The complete agreed scope is usable offline, documented, and verified without regressions in data preservation.

## Test boundaries and completion criteria

Prefer observable application commands backed by the actual browser adapters for integration tests. Continue using the existing injected repository/session ports for domain and failure tests. Do not mock IndexedDB in tests intended to verify transactions, migrations, or cross-tab ownership.

- [ ] Every locked product behavior above is covered by an appropriate assertion or visual/accessibility inspection.
- [ ] Existing-book migration preserves manuscript, notes, pictures, brainstorming, goals, settings, restore points, and recoverable legacy records.
- [ ] Failures retain unsaved drafts and never redirect writes or recovery actions to another entry.
- [ ] Two different books work concurrently; two writers to one book remain fenced.
- [ ] Full backups and JSON preserve their documented authoring data and cover behavior, with no cross-entry history leakage.
- [ ] Trashed books retain their data; permanent deletion observes retention and reference checks.
- [ ] Unknown or corrupt entries remain recoverable while other books remain usable.
- [ ] The dashboard matches the reference's overall hierarchy and proportions across desktop and narrow screens.
- [ ] Required checks pass; coverage targets remain at least 80% for handwritten application code and 90% for critical domain/persistence logic.

## Scope boundaries

No Word/plain-text imports, full-manuscript search from the homepage, cloud library, accounts, synchronization, physical bookshelf rendering, folders/tags, manual ordering, or new app-wide settings system. The mockup's Folio branding and settings icon do not authorize a rebrand or additional settings features. Existing per-book settings remain available.

This plan does not implement or publish the feature. It is ready to be split into dependency-ordered local tickets or implemented in the sequence above when requested.
