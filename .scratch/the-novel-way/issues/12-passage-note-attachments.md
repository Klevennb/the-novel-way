# 12: Attach notes to passages

**What to build:** Attach private notes to manuscript passages, keep attachments meaningful as the prose changes, and explicitly reattach notes whose text has disappeared.

**Blocked by:** 08: Keep private chapter notes; 11: Write formatted prose with personal writing settings.

**Status:** ready-for-agent

**Completed:** 2026-12-09

- [x] Create text-range notes with stable block references, offsets, and retained private excerpt/context, and navigate from a note to its surviving passage.
- [x] Map anchors through insertion, partial deletion, splitting, merging, formatting, and undo/redo; commit content, anchor changes, and activity in one transaction.
- [x] Total passage deletion retains the note body and prior context in a visibly detached state rather than guessing a new location.
- [x] Provide keyboard-accessible explicit reattachment and preserve other notes and their identities during that operation.
- [x] Keep note content and excerpts out of reader/print projections and word counts; preserve attachments in available backup, trash, and restore workflows.
- [x] Regression tests cover representative edits, multiple/cross-block ranges, detachment/reattachment, failed atomic saves, undo/redo, and chapter recovery.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented passage notes in book schema 6. The editor adapter maps range
anchors through every transaction, refreshes their private excerpt/context and
detaches anchors whose text is removed. Placement stamps keep notes created or
reattached after an edit intact when that edit is undone or redone. Prose,
mapped anchors and activity commit in one snapshot. The notes panel adds
keyboard-operable "Add note to selected passage", "Go to passage" (also in
read-only tabs), a detached state with the last text and context, and
"Attach to selected passage". Notes stay out of projections and word counts.
Trash/restore, full backups (cross-browser and offline) and recovery downloads
carry attachments. Schema 1–5 books normalize without rewriting storage.

Final verification: 96 unit tests, 186 Chromium/Firefox development checks,
20 production offline checks, combined coverage gate (critical 95.29% lines,
90.38% branches), formatter, lint/boundaries, strict TypeScript and
production build passed. See `docs/adr/0011-passage-note-attachments.md` and
`docs/reviews/ticket-12.md` for the decision, fixed defects and limitations.
