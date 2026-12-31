# 12 — Show tab control only when it matters

**What to build:** "Release editing control" is shown even with one tab open, and the take-control dialog speaks in system terms. (F35, F36)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-31

- [x] Show Release editing control only when another tab of the same book is open, using the presence from ADR 0053.
- [x] Reword the take-control dialog to "Write in this tab? The other tab will become read-only."
- [x] Keep the Bookshelf link's release, which frees a book for Trash.
- [x] Browser tests cover one tab, two tabs and the new wording.

## Comments

2026-12-31 (agent): Implemented on `feat/tab-control-when-needed`
([ADR 0060](../../../docs/adr/0060-release-only-when-another-tab-is-open.md)).
ADR 0053's owner lock does not name a book, so each writing page now also
holds a lock named after its book and owner, and the editing tab lists held
locks to find another tab of the same book. Unknown answers keep Release
visible. The dialog's button is now **Write in this tab**; every browser test
that took control was updated to the new name.
