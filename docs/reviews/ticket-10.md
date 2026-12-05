# Ticket 10 review

Reviewed December 5, 2026 against `189efb49ac2f12c39bd093cfd08b62a77c1c23e4` using the implement skill's required code-review workflow. Source implementation commit: `e9c4452`. Originating spec: `.scratch/the-novel-way/issues/10-chapter-organization-and-recovery.md`.

## Standards

No hard standards violations found.

Two maintainability judgment calls:

- `chapter-commands.ts`: `applyChapterCommand` combines creation, metadata, membership, movement, removal, and restoration. AGENTS.md �3 asks for functions under 40 lines where practical. Extracting removal/restoration could make preservation rules easier to inspect.
- Chapter status values repeat in `writing-book.ts`, `writing-validation.ts`, and the organization controls. Possible Duplicated Code: a shared readonly status list could drive the type, validation and controls.

The changes respect the persistence boundary, retain chapter and note identities, validate incoming snapshots and committed transitions, and document the schema extension. No content-preservation defect identified.

These two low-priority judgments are accepted for this focused slice: the command file has one responsibility and remains under 200 lines, with explicit independently tested branches. Centralizing the status vocabulary is a reasonable future cleanup.

## Spec

No confirmed findings. The implementation covers chapter creation, renaming, reordering, act membership, reversible statuses and positive word targets; preserves removed chapters and notes in persistent trash; records atomic labeled structural adjustments; and extends backup/offline coverage. No unrequested scope identified.

Standards: 0 hard findings, 2 low-priority maintainability judgments. Spec: 0 findings.

## Follow-up review

A final drag-and-drop journey found that reordering before an explicit chapter selection could switch the editor to the new first chapter. The session now preserves a surviving active chapter ID across every state publication, including remote observations. Removal selects the next available first chapter; restoration preserves the current surviving selection. A red-then-green unit regression and both browser drag journeys verify the fix. The Spec reviewer reviewed the final selection fix and additional tests and reported no material concerns.

## Executed validation

- All 74 unit tests across 14 files passed with coverage collection.
- All 156 development browser checks passed: 79 Chromium and 77 Firefox. These include keyboard moves, dragging, chapter-detail draft recovery, empty acts/manuscript, deletion/restoration, atomic failure rollback and retry, ownership fencing, legacy normalization, and full backups with trash, statuses and targets transferred between both browsers.
- All 20 production offline checks passed in Chromium and Firefox, including chapter trash/status/target preservation in full backup/restore, cold reopening with the HTTP server stopped, offline editing, recovery controls and application update handling.
- Combined coverage gates passed: 92.95% overall lines; critical manuscript/book/notes/recovery/persistence code 93.85% lines, 96.96% functions and 90.79% branches. New chapter commands and transition validation report 98.37% and 98.18% line coverage respectively under the existing combined methodology.
- Formatting, ESLint, feature-boundary/runtime-cycle checks, strict TypeScript and the production build passed. The pre-existing large experiment bundle warning remains.
- Browser checks ran outside the filesystem sandbox because Firefox crashed before opening a page inside it. Final development checks used a fresh Vite server without source changes during the run; production offline checks used the built preview.

## Preservation and limits

Book schema 4 normalizes schemas 1�3 without rewriting original stored bytes. Database version 3 and canonical manuscript/count versions remain unchanged. No dependencies or destructive migrations were introduced. Trash retains complete chapter records, original ordering context, notes and structural activity indefinitely; there is no permanent-delete control. Restore never overwrites newer chapter content. Picture references remain canonical, but complete picture backup requires the production media store from ticket 13; unsupported picture packages continue to fail explicitly. JSON transfer remains ticket 15.

## Recovery checklist

1. Open Organize chapters, find the removed chapter under Chapter trash, and choose Restore. If no chapter remains, the empty manuscript still offers creation, restoration, backup and recovery controls.
2. On Save failed, keep the tab open. Retry save after storage becomes available or download a recovery copy containing the latest queued chapter changes and unapplied chapter-detail fields.
3. Download a full backup after changes are saved. Preserve the external file; a browser download request alone does not prove durable storage.
4. To recover on another installation, choose the full backup, inspect its preview and explicitly restore. Chapter trash and its private notes remain recoverable there. Keep the same origin/profile for ordinary reopening.
