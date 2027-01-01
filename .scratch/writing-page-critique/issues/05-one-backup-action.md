# 05 — Offer one way to back up a book

**What to build:** The page offers four similar downloads, and it isn't clear which one keeps the author safe. Offer one obvious "Back up this book" action and move transfer and recovery files elsewhere. (F18)

**Blocked by:** 04 — Name backups after the book and remind beside the status

**Status:** ready-for-agent

- [ ] Make "Back up this book" the single backup action on the writing page.
- [ ] Move JSON transfer and legacy recovery downloads to a clearly labeled secondary place, without removing them.
- [ ] Keep restore, transfer import and recovery behavior unchanged, and update the user guide.
- [ ] Browser tests cover each download from its new place.

## Comments

Needs a decision on where transfer and recovery files go: a section on the Bookshelf, a book settings page, or a collapsed area on the writing page.

2027-01-01 (maintainer): **Decided: a collapsed area on the writing page.** JSON transfer and legacy recovery downloads move into a collapsed `More download options` area beside Back up this book.
