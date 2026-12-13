# 04 — Make the bookshelf the homepage

**What to build:** Launch into a responsive bookshelf that shows the existing preserved book as a card, or an empty-library creation tile, and lets the author open that book and return safely from its workspace.

**Blocked by:** 02 — Keep writing, recovery, and backups bound to their book; 03 — Keep reading, printing, and progress bound to their book.

**Status:** ready-for-agent

- [ ] Make the root homepage the bookshelf with The Novel Way branding, a My Novels heading, upright pale default covers, small color accents, and accessible cards. Use the agreed mockup's basic hierarchy; final visual matching belongs to ticket 12.
- [ ] Show the migrated current book once without requiring export/re-import, with its complete workspace and recovery data preserved. An empty library offers Start New Novel linked to the working first-book setup flow; always-available additional-book creation follows in ticket 05.
- [ ] Display title, canonical manuscript word count, optional whole goal percentage capped at 100%, and last-edited date. Preserve actual counts beyond the goal, exclude author-only material, and use an honest unavailable-date fallback when migration cannot establish one.
- [ ] Read validated catalog summaries without loading all manuscripts or decoding picture bytes to render the homepage. Provide loading, empty, storage-failure, and individual unavailable-entry states with actionable recovery.
- [ ] Opening a card navigates using explicit local entry identity and updates last-opened metadata without changing the edited date or claiming ownership from the bookshelf itself.
- [ ] Provide a consistent top-left Bookshelf action throughout book views. Flush pending editor changes before leaving; failed saves or unsafe drafts retain the working surface and retry/recovery actions.
- [ ] Routes with no selected entry lead to the bookshelf. Missing, unsupported, or otherwise unavailable entries never silently select another book.
- [ ] Relocate technical demonstrations to a dedicated development route, preserving their disposable-data separation and working build/navigation references.
- [ ] Complete the compatibility refactor by retiring implicit global selection from production consumers only after both migration batches are in place. Preserve historical storage and diagnostic access.
- [ ] Update build/offline assets affected by the route change now; do not leave the existing offline app broken until final verification. Add browser coverage for legacy migration, empty state, card opening, guarded navigation, and keyboard access.
- [ ] Update setup/navigation documentation and run formatter, lint/boundary checks, type checking, applicable tests, and production build.
