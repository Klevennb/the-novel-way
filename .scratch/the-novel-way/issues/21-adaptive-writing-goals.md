# 21: Follow an optional adaptive writing goal

**What to build:** Set or change an optional writing goal and receive a daily target that adapts to remaining words and calendar days.

**Blocked by:** 09: Create a book from a starting template; 20: Inspect daily and chapter writing progress.

**Status:** ready-for-agent

**Completed:** 2026-12-10

- [x] Create, edit, or remove a target word count and inclusive start/end dates; validate positive targets and ordered real calendar dates, and retain the onboarding goal.
- [x] At each eligible day's opening, calculate the ceiling of nonnegative remaining words divided by inclusive remaining calendar days using the book's reporting timezone.
- [x] Hold that day's target steady while daily progress changes, recompute after an explicit goal edit, and adjust the following day's suggestion for being ahead or behind.
- [x] Before the start date show when the goal begins; at/above target show completion; after the end date show remaining words and an action to revise dates without division by zero or negative targets.
- [x] No-goal mode preserves all word counts and activity tracking; chapter word targets remain independent and never automatically mark chapters complete.
- [x] Persist goals across reopen and available backup/transfer flows; test one-day goals, start/end boundaries, DST, midnight reopening, explicit edits, completion, overdue and no-goal states with controlled clocks.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented on `feature/21-adaptive-writing-goals`. See the
[review and verification notes](../../../docs/reviews/ticket-21.md) and
[ADR 0022](../../../docs/adr/0022-adaptive-writing-goals.md).
