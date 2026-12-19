# 04 — Make the bookshelf the homepage

**What to build:** Launch into a responsive bookshelf that shows the existing preserved book as a card, or an empty-library creation tile, and lets the author open that book and return safely from its workspace.

**Blocked by:** 02 — Keep writing, recovery, and backups bound to their book; 03 — Keep reading, printing, and progress bound to their book.

**Status:** ready-for-agent

**Completed:** 2026-12-18

- [x] Make the root homepage the bookshelf with The Novel Way branding, a My Novels heading, upright pale default covers, small color accents, and accessible cards. Use the agreed mockup's basic hierarchy; final visual matching belongs to ticket 12.
- [x] Show the migrated current book once without requiring export/re-import, with its complete workspace and recovery data preserved. An empty library offers Start New Novel linked to the working first-book setup flow; always-available additional-book creation follows in ticket 05.
- [x] Display title, canonical manuscript word count, optional whole goal percentage capped at 100%, and last-edited date. Preserve actual counts beyond the goal, exclude author-only material, and use an honest unavailable-date fallback when migration cannot establish one.
- [x] Read validated catalog summaries without loading all manuscripts or decoding picture bytes to render the homepage. Provide loading, empty, storage-failure, and individual unavailable-entry states with actionable recovery.
- [x] Opening a card navigates using explicit local entry identity and updates last-opened metadata without changing the edited date or claiming ownership from the bookshelf itself.
- [x] Provide a consistent top-left Bookshelf action throughout book views. Flush pending editor changes before leaving; failed saves or unsafe drafts retain the working surface and retry/recovery actions.
- [x] Routes with no selected entry lead to the bookshelf. Missing, unsupported, or otherwise unavailable entries never silently select another book.
- [x] Relocate technical demonstrations to a dedicated development route, preserving their disposable-data separation and working build/navigation references.
- [x] Complete the compatibility refactor by retiring implicit global selection from production consumers only after both migration batches are in place. Preserve historical storage and diagnostic access.
- [x] Update build/offline assets affected by the route change now; do not leave the existing offline app broken until final verification. Add browser coverage for legacy migration, empty state, card opening, guarded navigation, and keyboard access.
- [x] Update setup/navigation documentation and run formatter, lint/boundary checks, type checking, applicable tests, and production build.

## Comments

**2026-12-18** — Implemented on `feat/04-bookshelf-homepage`. See
[ADR 0030](../../../docs/adr/0030-bookshelf.md) for routing, first setup
and catalog recovery. Returning to the shelf flushes pending prose. A later
navigation or Stay choice cancels an earlier pending departure.

Formatting, lint, boundary checks, strict type checking, 461 unit tests and
the production build passed. The seven bookshelf journeys passed in both
Chromium and Firefox, as did the eight-check smoke gate and six targeted
production offline checks. The final Chromium run passed all 18 bookshelf,
navigation and tab checks. Full release and stress suites were not run.
