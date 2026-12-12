# Ticket 27 review

Reviewed December 11, 2026 against the starting commit `f67b72e`. Spec:
`.scratch/the-novel-way/issues/27-storage-migrations-and-updates.md`.
Decision: [ADR 0025](../adr/0025-storage-upgrades-and-compatible-cache-updates.md).

## Behavior

- Persistent storage is an explicit author request. Capacity information,
  unsupported/denied persistence, retry and external-backup guidance remain
  available without removing material automatically.
- Older book schemas open read-only. Explicit upgrading uses verified exact
  safety preservation, validated staging and the existing atomic activation.
  Interrupted work retains the original and any committed candidate. Launch
  never retries conversion automatically.
- Native database versions newer than this app are rejected before normal
  transactions, including automatic reopening after a version change. Unknown
  book, document and count contracts remain recoverable rather than editable.
- Diagnostic downloads read every store without requesting a database version.
  They preserve binary and supported native values, and explicitly fail on
  cycles or unsupported native types. They are separate from importable backups.
- Cache updates wait for existing clients, check data-version compatibility at
  installation and activation, and re-verify assets before removing old caches.
  Book storage is never removed by a cache update.

## Standards

The independent review found two issues: diagnostic serialization could omit
native values, and a later handoff could normalize away an exact safety copy.
Both were fixed with regression tests. Diagnostics now encode supported native
values or fail explicitly. Canonically equal recovery rows retain their original
stored payload. The follow-up review found no remaining concrete Standards issue.

## Spec

The independent review found that Dexie could reopen a newer database, and that
diagnostics needed native-value preservation. Both are fixed. The database guard
is a sticky readiness subscription; its regression covers fresh and already-used
repositories after a native version change. Follow-up review reports no remaining
concrete Spec findings. There was no scope-creep finding.

Final review: Standards 0 remaining; Spec 0 remaining; no outstanding worst issue.

## Verification

- All 398 unit/integration tests pass with coverage enabled.
- The complete Chromium run executed 209 checks: 207 passed. Two existing
  delayed-save navigation checks failed because the long-lived development
  server served both timestamped and untimestamped repository module instances.
  The coverage artifacts show both URLs, so the test patched a different class
  instance. After restarting the server, both checks passed twice unchanged
  (4/4), with all assertions retained.
- The final focused Firefox run passes all 16 storage, upgrade, durability,
  legacy-restore and database migration checks. The enhanced diagnostic suite,
  including the actual recovery download, also passes 3/3 in each browser.
- All 42 production offline journeys pass in Chromium and Firefox, including
  the new explicit offline upgrade with exact original preservation, rejected
  incompatible updates, restart recovery, reader/print resources and transfers.
  The update handoff check now waits for completed Chromium activation before
  reopening, avoiding an old-worker client race; its saved-content and cache
  assertions remain unchanged. It also passed twice in each browser in isolation.
- Combined coverage passes the repository gate: 94.88% overall lines; critical
  domain/persistence coverage is 94.28% lines, 94.14% functions and 89.16% branches.
- Formatter, lint, boundary/cycle checks, strict type checking and production
  build pass. The build retains its existing large-chunk advisory.

## Practical recovery checks

1. Keep the browser profile and origin intact. Download a full backup before
   explicitly upgrading an older book, and save/close other app tabs.
2. If upgrading fails, download the original recovery copy or a full backup,
   check capacity and inspect retained candidates under Book backup. Retry only
   explicitly; do not clear site data to fix an upgrade.
3. For newer/unsupported data, use a compatible app. If ordinary opening fails,
   download the read-only diagnostic and keep browser data until recovery is
   complete. A diagnostic is not an importable full backup.
4. Before changing scheme, host or port, download a full backup at the old
   origin, restore it at the new origin and check the writing and pictures there.

## Limits

Browser durability is not an external backup guarantee. Diagnostics are held in
memory and may fail for very large datasets or unsupported native values; those
failures leave browser data unchanged. Schema layout upgrades remain additive;
this ticket introduces no destructive database-layout migration or new formats.
The development test runner should use a fresh server after source edits so
timestamped hot-reload modules cannot bypass its delayed-save test hooks. No
assertions or timeouts were weakened to obtain the recorded results.
