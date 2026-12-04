# Ticket 08 implementation review

Baseline: `ecf45aa`; implementation commit: `9c8a693`.
Command: `git diff ecf45aa...HEAD`. Independent standards/spec reviews were
followed by read-only confirmation of the fixes.

## Standards

**P2 — A rejected note edit was not preserved for recovery.** A failed note
command left title/body only in DOM controls; refresh replaced that input from
accepted state, and navigation/recovery omitted it. This violated AGENTS.md
sections 8 and 9. The public presentation regression failed before the fix.

**Resolved:** raw note identity, chapter context, title, and body survive refresh,
participate in unsafe-work guards, and enter `unprocessedNotes` recovery data.
Browser integration verifies guarded navigation and the writing view's actual
recovery output, even after the accepted save queue settles.

**P2 follow-up — Save indicators could still claim success for rejected input.**
The notes and global indicators used only accepted-session status while raw
notes remained pending, contrary to AGENTS.md section 8.

**Resolved:** raw note edits display an explicit failure in both indicators, and
draft-state changes immediately refresh the parent guard/status. The reviewer
confirmed both findings resolved and found no new concrete defects or
consequential baseline smells.

Standards: 2 findings resolved, 0 unresolved; worst original severity P2.

## Spec

**P1 — Restoring over an untouched legacy book was blocked.** The ticket requires
extending full-backup round trips. A normalized schema-two baseline was compared
against raw schema-one storage, so new staging and old-stage activation failed.

**Resolved:** baseline comparisons normalize both validated representations.
Real IndexedDB regressions for a new restore over untouched legacy content and
resuming a preexisting schema-one stage failed before the fix and pass in both
browsers. Safety copies retain the previous book.

**P2 — Malformed legacy metadata bypassed recovery.** The ticket requires
extending recovery checks. Zod could skip migration on continuable errors while
the parent refinement accessed missing version-one notes, throwing instead of
returning the original recovery payload.

**Resolved:** envelope validation finishes before normalization, and notes
refinement checks the schema version. A malformed timezone/created-at regression
failed before the fix and passes afterward. The reviewer confirmed both fixes;
no concrete remaining spec defect or scope creep was identified.

Spec: 2 findings resolved, 0 unresolved; worst original severity P1.

## Verification

- Formatter/style check, ESLint/import-boundary/runtime-cycle checks and strict
  TypeScript passed. The production build passed, retaining the existing large
  experiment-bundle warning.
- All 57 unit tests across 11 files passed. All 136 browser checks passed across
  Chromium and Firefox with application source held fixed.
- All 20 final production offline checks passed in both browsers. Cold offline
  navigation/edit/reopening and offline full-backup download/restoration include
  private notes; worker/font resources and restart/update safeguards still pass.
- Combined coverage gates passed: 91.05% overall lines; critical
  manuscript/book/notes/recovery/persistence code 91.99% lines, 96.58% functions,
  and 91.64% branches. The notes feature has 100% lines/functions and 94.23%
  branches. Generated production workers are covered by real offline journeys
  rather than development source instrumentation.
- Journeys cover keyboard creation/selection, optional titles, plain-text
  rendering, edit/reopen, persisted removal/session undo, quota failures,
  retry/recovery, tab takeover with losing drafts, real transaction rollback,
  actual PDF text/metadata privacy, and cross-browser full-backup restore.

The takeover test initially paused both tabs because Playwright's clock is
shared across the context. Advancing that clock explicitly verified the new
owner's autosave without altering the application. The initial browser command
was not executed when automatic approval review hit a usage limit; verification
continued through the normal approved path after the user's continue request.
No tests were weakened or skipped. JSON transfer and persistent note trash are
later features; current full-backup, recovery, and offline contracts include
notes, and session removal undo is explicitly labeled as temporary.
