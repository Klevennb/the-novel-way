# 07 — Make the chapter list usable

**What to build:** Rows in the chapter list do nothing when clicked and don't mark the current chapter, and a book with no chapters is a dead end. (F27, F29)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Clicking a row, or pressing Enter on it, opens that chapter with focus in its text.
- [ ] Mark the current chapter visibly and with `aria-current`.
- [ ] Show each chapter's status and word count, using the canonical word count.
- [ ] With no chapters, offer "Create a chapter" and "Restore from trash" where the text would be.
- [ ] Browser tests cover opening by click and keyboard, the current marker, and the empty book.
