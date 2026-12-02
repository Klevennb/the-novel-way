# 20: Inspect daily and chapter writing progress

**What to build:** See manuscript and chapter word counts and daily net growth that accurately distinguish drafting from structural or recovery adjustments.

**Blocked by:** 10: Organize and recover chapters; 11: Write formatted prose with personal writing settings.

**Status:** ready-for-agent

- [ ] Show total manuscript words, chapter word counts/statuses/optional targets, and daily net growth with accessible charts and equivalent tables that allow negative values.
- [ ] Use the shared versioned counter for manuscript text, internal headings, quotations, and captions; exclude metadata titles, generated contents, alt text, notes, placeholders, and brainstorming.
- [ ] Adding 800 words and deleting 300 yields +500; paste and undo/redo count actual text changes while formatting, renaming, reordering, and moving existing text within the book create no new book-level writing.
- [ ] Attribute operations to their original editing date in the book's fixed reporting timezone, retain per-date deltas across delayed saves, and count retries only once.
- [ ] Label chapter removal/restoration and chapter recovery as structural/recovery adjustments; whole-book restoration reinstates recorded history instead of counting the imported book as new work.
- [ ] Keep historical chapter activity interpretable after deletion and render useful no-goal/empty-history states without invented streak or finish-date metrics.
- [ ] Use controlled-clock and real-save integration tests for midnight, DST, timezone changes, retries, negative totals, structural changes, caption counts, and aggregate/per-chapter agreement.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
