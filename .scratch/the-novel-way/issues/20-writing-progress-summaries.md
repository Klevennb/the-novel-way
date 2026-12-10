# 20: Inspect daily and chapter writing progress

**What to build:** See manuscript and chapter word counts and daily net growth that accurately distinguish drafting from structural or recovery adjustments.

**Blocked by:** 10: Organize and recover chapters; 11: Write formatted prose with personal writing settings.

**Status:** ready-for-agent

**Completed:** 2026-12-10

- [x] Show total manuscript words, chapter word counts/statuses/optional targets, and daily net growth with accessible charts and equivalent tables that allow negative values.
- [x] Use the shared versioned counter for manuscript text, internal headings, quotations, and captions; exclude metadata titles, generated contents, alt text, notes, placeholders, and brainstorming.
- [x] Adding 800 words and deleting 300 yields +500; paste and undo/redo count actual text changes while formatting, renaming, reordering, and moving existing text within the book create no new book-level writing.
- [x] Attribute operations to their original editing date in the book's fixed reporting timezone, retain per-date deltas across delayed saves, and count retries only once.
- [x] Label chapter removal/restoration and chapter recovery as structural/recovery adjustments; whole-book restoration reinstates recorded history instead of counting the imported book as new work.
- [x] Keep historical chapter activity interpretable after deletion and render useful no-goal/empty-history states without invented streak or finish-date metrics.
- [x] Use controlled-clock and real-save integration tests for midnight, DST, timezone changes, retries, negative totals, structural changes, caption counts, and aggregate/per-chapter agreement.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.


## Comments

The author confirmed that earlier chapter-version recovery remains in ticket
26. This ticket reports existing writing, chapter-removal and chapter-restored
operations; ticket 26 will extend classification/labels with its new recovery
operation. No book, database, backup or transfer schema changes were needed.

`/progress.html` reports saved manuscript/chapter counts, independent statuses
and optional targets, dated net text changes and structural adjustments. The
signed chart has equivalent daily and chapter tables; historical chapter
labels remain available after removal. Empty, no-goal, recovery and storage
failure states preserve writing and show whether figures are last-known.

Verification: 266 unit tests, 340 browser tests in Chromium/Firefox, and offline
progress checks in both browsers passed. TypeScript, lint, boundaries,
production build and changed-file formatting pass. Merged line coverage is
94.68% overall and 94.27% for critical code. Repository-wide format checking
still flags 65 unchanged files; the existing large PDF bundle warning remains.

See `docs/adr/0019-derived-writing-progress.md` and
`docs/reviews/ticket-20.md` for the design, scope decision and verification.
