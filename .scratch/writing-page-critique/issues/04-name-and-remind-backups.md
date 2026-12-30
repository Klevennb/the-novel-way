# 04 — Name backups after the book and remind beside the status

**What to build:** Every backup downloads as `the-novel-way.novelway`, and the overdue-backup reminder sits far below the chapter. (F19, F20)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2026-12-30

- [x] Name backup and recovery downloads after the book title and the date, for example `My Novel 2026-12-30.novelway`. Remove characters file systems refuse, and fall back to the current name for an empty title.
- [x] Show a quiet notice beside the save status when a backup is overdue, with a link to the backup action. It never covers the text or the save bar.
- [x] Keep the existing reminder rules; only the place changes.
- [x] Unit tests cover file names with unusual titles and the fallback. Browser tests cover the downloaded name and the overdue notice.

## Comments

- Recovery copies use the same name with ` recovery` (or ` saved version` for
  Download saved version) before `.json`. The recovery download for a stored
  book this version can't read keeps `the-novel-way-recovery.json`, since its
  title can't be trusted. JSON transfers keep their name; ticket 05 decides
  where they go.
- The notice is refreshed when the backup section is, as the full reminder
  was: on opening the book and after a backup download. It does not appear
  while writing in a session that began before the day was up.
