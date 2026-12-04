# 05: Protect writing across tabs and navigation

**What to build:** Keep one tab in control of editing and preserve unsaved writing during navigation, conflicting saves, or ownership changes.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

**Completed:** 2026-12-04

- [x] Additional tabs open read-only, refresh from committed revisions, and clearly show editing ownership; notifications are hints and transactional checks remain authoritative.
- [x] Ownership takeover validates the current owner/revision and preserves losing in-memory work for explicit recovery instead of silently replacing it.
- [x] Internal navigation with unsaved or failed work offers a safe way to stay, save/retry, or recover the buffer; use browser-supported lifecycle warnings without claiming they survive every crash.
- [x] A conflict exposes both committed content and the unsaved draft without automatically merging or discarding either.
- [x] Feature error boundaries leave navigation and draft-recovery controls reachable, and keyboard focus follows conflict and navigation dialogs predictably.
- [x] Automated real-browser cases cover simultaneous writers, missed notifications, owner loss/takeover, navigation during saving, stale retries, and retained recovery content.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented fenced editing ownership, read-only revision refresh with polling fallback, explicit takeover/conflict recovery, guarded navigation and lifecycle warnings, and a protected editor region. Database version 2 adds coordination metadata without rewriting version 1 book content. See [the decision](../../../docs/adr/0004-fenced-editing-control.md) and [review/verification evidence](../../../docs/reviews/ticket-05.md). Both standards review findings were fixed with regressions; the spec review found no gaps. Full unit/browser/offline suites and coverage gates passed. Portable backup/transfer codecs and offline startup remain their own tickets.
