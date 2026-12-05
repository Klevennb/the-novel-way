# Ticket 09 implementation review

Baseline: `5e43463`. Review command: `git diff 5e43463...HEAD`.
Independent standards and spec reviews covered the implementation and confirmed
follow-up recovery fixes before completion.

## Standards

**P2 - Retry could retarget rejected prose after a cross-tab replacement.**
The original failed prose draft retained a chapter ID, but retry rendered its
text using the session's current active chapter. A remote replacement could
change that target while the rejected command had left accepted state saved.
This violated AGENTS.md sections 1 and 8's content-preservation requirements.

**Resolved:** raw drafts capture the original book ID, chapter ID and text.
Rendering, editor retry and command submission check that target. A mismatch
keeps the editor hidden and recovery available; further input cannot relabel
the draft. Recovery exports both identities alongside the raw text. Regressions
failed before the fix for both whole-book replacement and same-book chapter
replacement, then passed in Chromium and Firefox. The reviewer confirmed the
fix and found no remaining consequential standards issue or baseline smell.

Standards: 1 finding resolved, 0 unresolved; worst original severity P2.

## Spec

**P2 - Failed prose drafts omitted their chapter association in recovery.**
The ticket requires extending recovery checks for newly persisted data. A
rejected Chapter 4 edit survived as `unprocessedText`, but recovery contained
no selected-chapter identity to associate it with the manuscript.

**Resolved:** capture identity when input occurs and export
`unprocessedBookId`, `unprocessedChapterId` and `unprocessedText`. The regression
confirmed the missing ID before the fix, and now verifies preserved text,
original identity, unchanged canonical content and blocked retargeting. The
reviewer confirmed resolution and found no remaining concrete spec defect or
scope creep.

Spec: 1 finding resolved, 0 unresolved; worst original severity P2.

## Verification

- Formatter/style checks, ESLint/import-boundary/runtime-cycle checks, strict
  TypeScript and the production build passed. The existing large experiment
  bundle warning remains.
- All 66 unit tests across 13 files passed with coverage collection.
- The final development suite exercised 150 scenarios across Chromium and
  Firefox: 149 passed in the full run. One Firefox fault-injection test raced
  initial editor mounting, injecting its error before the draft could be typed.
  It now waits for the editor before injection. The complete tab-journey file
  was rerun in both browsers: all 12 checks passed, including that regression.
  Application source was unchanged by this test-readiness correction.
- All 20 production offline checks passed in both browsers. These include
  browser restart with the HTTP server stopped, template chapters/groups,
  author and goal preservation, editable guidance, and offline backup/restore.
- Combined coverage gates passed: 92.06% overall lines; critical
  manuscript/book/notes/recovery/persistence code 92.99% lines, 97.08% functions
  and 91.80% branches. The onboarding rules have 100% line coverage.
- The onboarding page was visually inspected at a 390-pixel mobile width.
  Inputs, previews and backup controls fit without horizontal overflow.
- Browser checks ran outside the filesystem sandbox because Firefox crashed
  before creating a page inside it. Fresh Vite servers avoid stale hot-reload
  module instances invalidating fault-injection instrumentation.

## Scope and preservation

Book schema 3 normalizes schemas 1 and 2 in memory without rewriting their
stored bytes. Database version 3 and canonical manuscript/count versions remain
unchanged. Atomic creation, failed creation/retry and competing submissions
were tested for each template. Full backups preserve all chapters, act groups,
private guidance, metadata, optional goals and retained snapshots across browsers.
No dependencies or destructive migrations were introduced.

Unfinished setup resumes in the same tab through temporary session storage.
Goals are collected, validated, displayed and preserved; adaptive calculations
remain ticket 21. Existing books reopen directly; starting another book remains
reserved for ticket 14's preservation workflow. JSON transfer is still ticket 15.
