# Ticket 26 review

Reviewed December 11, 2026 against `main` (`3870bcb`). Spec:
`.scratch/the-novel-way/issues/26-restore-points-and-retention.md`.
Decision: [ADR 0024](../adr/0024-restore-points-and-explicit-retention.md).

## Policy adjustment

After maintainer review, deleted material is kept for **at least** 30 days,
and permanent removal (expired trash, unused picture files) happens only when
the author explicitly chooses it. Expiring automatic restore points remains
automatic, because those are copies rather than live content. "Every five
minutes of active editing" is read as "at most every five minutes, only after
a committed save that changed the book".

## Behavior

- Automatic restore points are created after committed saves in a separate
  transaction, so a failed checkpoint never fails a save. Each book keeps its
  20 newest points plus the newest point of each of the last 30 reporting
  days. Pre-restore, pre-replacement and pre-chapter-recovery points (and
  legacy copies without a reason) stay pinned until removed explicitly.
  Pre-migration is defined for ticket 27.
- The Restore points panel lists every retained copy, newest first, with its
  reason and retention. It offers whole-book restore (the existing staged
  handoff, which pins `pre-restore`), chapter recovery and removal.
- Chapter recovery checks that it applies, pins the committed book, then
  saves through the fenced queue. It restores the chapter's title, details,
  text and notes; later notes stay, reconciled; and it records a
  `chapter-recovered` adjustment today (book schema 12).
- The Storage and cleanup panel shows usage, the trash with eligibility dates,
  and unused picture files. Cleanup is offered explicitly, and the panel
  warns at 80% of the quota or after a quota failure.
- The backup panel reminds gently once the book has changed since the last
  download request and a day has passed. It never treats a request as a
  verified file.
- Backup format 5 and transfer format 4 carry restore point reasons. Older
  formats still import.

## Limitations

- `writing-session.ts` is 483 lines (439 before this ticket). It is under the
  500-line limit but above the soft limit; the new commands delegate to pure
  modules.
- Restore points are kept in this browser only. Storage use is up to about 50
  full snapshots per book.

## Verification

- All 391 unit/integration tests pass (`npm run test:coverage`), including
  new suites for retention under controlled clocks, chapter recovery, trash
  eligibility and purging, backup format 5 and transfer format 4 round trips,
  reminders, cleanup and checkpoint scheduling.
- Full Chromium browser suite: 195 of 196 pass. The exception is the existing
  `print-races` responsiveness check, a timing threshold (1412 ms against
  1233 ms) missed under coverage instrumentation. It passes 5 of 5 runs
  without instrumentation, and it passed in the earlier full run on this
  branch.
- New adapter checks and journeys pass in Chromium and Firefox (7 each):
  checkpoint cadence and expiry, interrupted checkpoints, pinning and
  removal, a full history, reference-safe picture cleanup, chapter and
  whole-book recovery, reminders and explicit trash removal.
- All 38 production offline journeys pass in both browsers, including a new
  restart-with-server-stopped chapter recovery from restore points.
- `offline-startup`'s update test used `clock.pauseAt(new Date())`, which
  races the running page clock. The extra startup work on this branch made
  it fail consistently. The target is now five seconds ahead; 6 of 6 runs
  pass in both browsers.
- Combined coverage gate passes: 94.9% lines overall; critical code 94.29%
  lines, 89.49% branches, 94.13% functions.
- TypeScript, ESLint, feature boundaries, the production build and
  changed-file Prettier checks pass. The build keeps the existing large PDF
  chunk warning.
