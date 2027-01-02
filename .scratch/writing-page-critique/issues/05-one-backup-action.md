# 05 — Offer one way to back up a book

**What to build:** The page offers four similar downloads, and it isn't clear which one keeps the author safe. Offer one obvious "Back up this book" action and move transfer and recovery files elsewhere. (F18)

**Blocked by:** 04 — Name backups after the book and remind beside the status

**Status:** ready-for-agent

**Completed:** 2027-01-01

- [x] Make "Back up this book" the single backup action on the writing page.
- [x] Move JSON transfer and legacy recovery downloads to a clearly labeled secondary place, without removing them.
- [x] Keep restore, transfer import and recovery behavior unchanged, and update the user guide.
- [x] Browser tests cover each download from its new place.

## Comments

Needs a decision on where transfer and recovery files go: a section on the Bookshelf, a book settings page, or a collapsed area on the writing page.

2027-01-01 (maintainer): **Decided: a collapsed area on the writing page.** JSON transfer and legacy recovery downloads move into a collapsed `More download options` area beside Back up this book.

2027-01-01 (agent): Implemented on `feat/more-download-options` (ADR 0064).
Download full backup is now **Back up this book**, the only backup action in
the Book backup card. Book transfer, Transfer backup check and legacy
recovery moved, unchanged, into a collapsed **More download options** area at
the foot of that card. The save bar's Download recovery copy stays, since it
rescues unsaved writing rather than backing up the book.
