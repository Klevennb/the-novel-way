# 05: Protect writing across tabs and navigation

**What to build:** Keep one tab in control of editing and preserve unsaved writing during navigation, conflicting saves, or ownership changes.

**Blocked by:** 04: Write, save, and reopen a first chapter.

**Status:** ready-for-agent

- [ ] Additional tabs open read-only, refresh from committed revisions, and clearly show editing ownership; notifications are hints and transactional checks remain authoritative.
- [ ] Ownership takeover validates the current owner/revision and preserves losing in-memory work for explicit recovery instead of silently replacing it.
- [ ] Internal navigation with unsaved or failed work offers a safe way to stay, save/retry, or recover the buffer; use browser-supported lifecycle warnings without claiming they survive every crash.
- [ ] A conflict exposes both committed content and the unsaved draft without automatically merging or discarding either.
- [ ] Feature error boundaries leave navigation and draft-recovery controls reachable, and keyboard focus follows conflict and navigation dialogs predictably.
- [ ] Automated real-browser cases cover simultaneous writers, missed notifications, owner loss/takeover, navigation during saving, stale retries, and retained recovery content.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
