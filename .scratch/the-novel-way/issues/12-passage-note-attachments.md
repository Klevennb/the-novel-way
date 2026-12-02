# 12: Attach notes to passages

**What to build:** Attach private notes to manuscript passages, keep attachments meaningful as the prose changes, and explicitly reattach notes whose text has disappeared.

**Blocked by:** 08: Keep private chapter notes; 11: Write formatted prose with personal writing settings.

**Status:** ready-for-agent

- [ ] Create text-range notes with stable block references, offsets, and retained private excerpt/context, and navigate from a note to its surviving passage.
- [ ] Map anchors through insertion, partial deletion, splitting, merging, formatting, and undo/redo; commit content, anchor changes, and activity in one transaction.
- [ ] Total passage deletion retains the note body and prior context in a visibly detached state rather than guessing a new location.
- [ ] Provide keyboard-accessible explicit reattachment and preserve other notes and their identities during that operation.
- [ ] Keep note content and excerpts out of reader/print projections and word counts; preserve attachments in available backup, trash, and restore workflows.
- [ ] Regression tests cover representative edits, multiple/cross-block ranges, detachment/reattachment, failed atomic saves, undo/redo, and chapter recovery.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
