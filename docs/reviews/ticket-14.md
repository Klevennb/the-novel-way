# Ticket 14 review

Reviewed December 9, 2026 against `c36fe05`. Originating spec:
`.scratch/the-novel-way/issues/14-safe-book-replacement.md`. Decision:
[ADR 0013](../adr/0013-verified-book-replacement.md).

## Defects found and fixed during implementation

**P1 - Form identity collisions.** The onboarding form and the book details
view both used `book-title`/`book-author`. Mounting a second setup form beside
an open book would have bound labels to the wrong inputs. The form is now
`mountStartingBookForm` with a per-mount ID prefix and its own labels.

**P2 - Restore-flavored errors for stale verifications.** An edit that lands
after staging fails activation with the restore message "Preview the package
again". After any failed handoff, the replacement view now rechecks the stored
book against the verified revision. If they differ, it discards the
verification and reports `OutdatedBackupError` instead.

**P2 - Asynchronous fault hooks could not abort transactions.** The
`after-safety` test hook became awaitable so tests can land a real edit
between transactions. A hook that returned a rejected promise inside a
transaction did not abort it. In-transaction points therefore throw
synchronously, and the hook's documentation says so.

**P3 - Wrapped quota errors.** The quota check from ticket 13 moved to
`src/shared/primitives/storage-errors.ts` so the replacement view also
recognizes Dexie-wrapped `QuotaExceededError`s.

**P3 - Ambiguous alert locator in the journey test.** For a moment after a
refused handoff, the setup form (with its own alert line) is still mounted, so
an unscoped alert query matched twice under load. The journeys now target the
workflow's own error line, and 5 repeated runs pass in both browsers.

## Deliberate behavior changes

- `BrowserWritingRepository.create` now uses the shared `isNewWritingBook`,
  which also refuses a non-empty trash (previously unreachable through
  schema-valid input).
- `mountBackupView` returns `{ refresh }`, so retained copies update after a
  replacement.
- Onboarding goal inputs now have `book-goal-*` IDs. No test or style
  depended on the previous IDs.

## Verification

- Unit: `tests/unit/book-replacement.test.ts` (verification outcomes,
  new-book rule, orchestration order and refusals) and
  `tests/unit/storage-errors.test.ts`.
- Browser (Chromium and Firefox): `book-replacement-handoff.spec.ts` injects
  faults after the safety copy, after staging, before and after the pointer
  switch, and a quota failure. It also lands real edits after verification,
  between the safety copy and staging, and between staging and activation.
  Every case keeps the prior book active and intact, refuses a stale
  verification, succeeds after renewed verification with exactly one active
  book, retains the prior book, and fences the old writer.
  `book-replacement.spec.ts` covers the UI journey (stale backup, non-backup
  file, cancel, keep-current dialog, template switch, reload) and editing
  after the check.

## Limitations

- Each attempt pins a safety copy, so repeated failures retain several
  identical copies. Retention is ticket 26.
- An interrupted attempt leaves its stage listed as "Review interrupted
  restore", which activation refuses once the book has changed.
- No new persisted book data or assets, so backup, transfer and offline
  fixtures needed no extension. The production offline suite was rerun.
- Two timing-sensitive tests (`writing-navigation.spec.ts:200` and
  `writing-tabs.spec.ts:88`, which wait to observe the transient "Saving…"
  status) failed once under full-suite load and passed in isolation and on
  the next full run. They do not touch this workflow.
