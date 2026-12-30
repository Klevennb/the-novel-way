# 04 — Name backups after the book and remind beside the status

**What to build:** Every backup downloads as `the-novel-way.novelway`, and the overdue-backup reminder sits far below the chapter. (F19, F20)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Name backup and recovery downloads after the book title and the date, for example `My Novel 2026-12-30.novelway`. Remove characters file systems refuse, and fall back to the current name for an empty title.
- [ ] Show a quiet notice beside the save status when a backup is overdue, with a link to the backup action. It never covers the text or the save bar.
- [ ] Keep the existing reminder rules; only the place changes.
- [ ] Unit tests cover file names with unusual titles and the fallback. Browser tests cover the downloaded name and the overdue notice.
