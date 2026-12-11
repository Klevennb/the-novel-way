# Ticket 21 review

Reviewed December 10, 2026 against starting main commit
`df70a7155f1ffc9795a2a0decae7cbb24be7e41a`. Spec:
`.scratch/the-novel-way/issues/21-adaptive-writing-goals.md`. Branch:
`feature/21-adaptive-writing-goals`. Decision:
[ADR 0022](../adr/0022-adaptive-writing-goals.md).

## Changes

- Writing goals can be created, explicitly revised or removed in Book details.
  Invalid dates and nonpositive/fractional word targets are rejected, preserving
  raw drafts for navigation guards and recovery downloads.
- The daily suggestion uses inclusive calendar days in the book's fixed timezone.
  Today's activity does not change it; explicit goal saves recalculate it, and
  the following day adapts to the remaining manuscript words. Upcoming,
  completed, overdue and no-goal states remain actionable.
- Progress uses the public book goal query and stays read-only. Chapter targets
  and statuses remain independent; goal edits do not create writing activity.
- Book schema 9 records the manuscript count at an explicit goal edit as a
  same-day baseline. Older snapshots normalize without rewriting their input.
  Backups and transfers preserve the baseline, including retained copies.
  Schema 8 transfers still import; older apps refuse newly saved schema 9 books.
  Database version and package format versions are unchanged.

## Standards

Parallel standards review found one low-priority stale comment describing the
current transfer schema as the schema that introduced omitted pictures.
The comment now describes current exports and schema 8 compatibility; the
reviewer confirmed it resolved. **0 remaining findings.** No material
architectural, content-preservation or maintainability violations were found.

## Spec

Parallel spec review: **0 material findings**. Goal validation, adaptive calendar
calculations, stable same-day suggestions, explicit edits, all goal states,
independent chapter targets, no-goal tracking and persistence match ticket 21.
No unrequested behavior was identified.

Review summary: Standards **0 remaining**, Spec **0**.

## Verification

- Full unit suite with coverage: **282 passed** in 40 files.
- Goal unit/integration tests cover controlled clocks, inclusive one-day goals,
  start/end boundaries, spring/fall DST, negative growth, structural changes,
  completion, no goal, explicit edits, failed-save recovery, read-only commands,
  schema 8 normalization, backups, transfers and retained copies.
- Goal browser journeys pass in Chromium and Firefox: create/edit/remove,
  midnight refresh/reopen in the fixed reporting timezone, invalid drafts,
  navigation guards and raw recovery downloads.
- The phone overflow assertion passes; the goal-controls screenshot was rendered
  and inspected visually.
- Production offline progress/goal journey: **2 passed**, Chromium and Firefox.
  This used an isolated preview on port 4174 while the development browser suite
  used 4173; the temporary configuration and output were removed afterward.
- Lint and feature-boundary checks, strict TypeScript, production build and
  repository-wide formatting check pass. The existing PDF bundle-size warning
  remains.
- Combined unit/browser coverage passes the repository gate: **94.75% lines /
  88.10% branches overall**; critical editor/persistence code **94.39% lines /
  89.60% branches**. Goal calculation and controls both have **100% line coverage**.
- Full browser suite: **346 passed** in Chromium and Firefox with two isolated
  workers. This includes backup/transfer, legacy migration/restore, editing
  ownership, failed persistence, midnight/DST saves, formatted writing, reader
  rendering and PDF stress journeys.

The initial browser run exposed metadata-error selector ambiguity after adding
the goal form, and legacy-schema assertions expecting 8 after normalization.
Selectors now identify their intended error, and normalization assertions expect
9 while retaining all manuscript/history preservation assertions. Firefox's
pre-page crash under restricted execution is avoided by running the tests
outside the workspace sandbox, without changing Firefox's own sandbox.

## Main integration

The branch was merged with main at `9cecabb` (tickets 22 and 23). The progress
page retains both adaptive goals and PDF page counts; the writing session
retains both goal and idea-board commands. The two branches had independently
used schema 9, so current books and transfers now use schema 10. Strict loading
accepts each earlier schema-9 shape without stripping fields or rewriting its
input. New regression coverage checks goal-only migration, board-only migration,
and retaining an explicit goal baseline through board edits, backup and transfer.
ADR 0022 records the version integration and avoids the ADR 0020 filename clash.

Post-merge verification: all **327 unit tests** pass; lint, feature boundaries,
TypeScript, formatting and the production build pass. All **4 production
offline checks** pass in Chromium and Firefox, including board/trash reopening
with the server stopped and progress with both goals and PDF page counts.
The affected browser suite passes **58 checks** across Chromium and Firefox,
covering goals, progress and PDF page counts, the idea board, legacy migration,
backup and transfer. This is separate from the earlier full 346-test run above.
An initial affected run was interrupted by development-server reloads during
formatting; the stable-files rerun passes without application changes.
