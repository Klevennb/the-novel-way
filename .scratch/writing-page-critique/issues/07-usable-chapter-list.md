# 07 — Make the chapter list usable

**What to build:** Rows in the chapter list do nothing when clicked and don't mark the current chapter, and a book with no chapters is a dead end. (F27, F29)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-30

- [x] Clicking a row, or pressing Enter on it, opens that chapter with focus in its text.
- [x] Mark the current chapter visibly and with `aria-current`.
- [x] Show each chapter's status and word count, using the canonical word count.
- [x] With no chapters, offer "Create a chapter" and "Restore from trash" where the text would be.
- [x] Browser tests cover opening by click and keyboard, the current marker, and the empty book.

## Comments

- Rows are buttons, so Enter and Space open them and a read-only tab can
  still open chapters. Opening goes through the switcher's `choose`, which
  applies or keeps pending chapter details as the switcher does. Rows are
  rebuilt only when the order or titles change; status, word count and the
  current mark update in place, so a drag is never interrupted.
- Restore from trash opens Organize chapters with focus on the first
  Restore button rather than guessing which chapter to bring back. It is
  hidden when the trash is empty (expired trash can be removed).
