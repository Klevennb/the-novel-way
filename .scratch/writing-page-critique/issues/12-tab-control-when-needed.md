# 12 — Show tab control only when it matters

**What to build:** "Release editing control" is shown even with one tab open, and the take-control dialog speaks in system terms. (F35, F36)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Show Release editing control only when another tab of the same book is open, using the presence from ADR 0053.
- [ ] Reword the take-control dialog to "Write in this tab? The other tab will become read-only."
- [ ] Keep the Bookshelf link's release, which frees a book for Trash.
- [ ] Browser tests cover one tab, two tabs and the new wording.
