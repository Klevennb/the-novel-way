# 14: Start another book without losing the current one

**What to build:** Start another book only after verifying a restorable full backup of the current book and preparing the replacement safely.

**Blocked by:** 06: Download and restore a full book backup; 09: Create a book from a starting template.

**Status:** ready-for-agent

**Completed:** 2026-12-09

- [x] Require the author to download a full book backup and select that downloaded package back for validation; a download request or picture-free transfer does not satisfy this requirement.
- [x] Verify that the selected package preserves the current book/revision and required referenced assets; intervening edits invalidate the earlier verification and require renewed preservation.
- [x] Keep the current book usable while the author chooses the new template and metadata, and retain a pinned safety copy before activation.
- [x] Stage and validate the new book, then atomically switch the active dataset; expose only one active book and never implicitly merge books.
- [x] Cancellation, invalid backup, insufficient space, interrupted setup, failed validation, or failed handoff leaves the prior book available.
- [x] Test the verified-backup-to-new-template journey and failure injection around every handoff step, including edits arriving after backup validation.
- [x] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.

## Comments

Implemented "Start another book" without storage version changes. The author
downloads a full backup and chooses that file. The app decodes it with the
normal admission rules and requires the active book's exact saved revision
plus identical picture hashes. Download requests alone, other books, earlier
revisions and non-backup files are refused. The writing surface stays
editable while the shared starting-book form collects the template, metadata
and goal. `stage` takes the verified saved book and compares it in the
safety-copy transaction, and the existing stage/activate baselines catch later
edits. Those edits are kept and require a new backup. The new book (checked by
`isNewWritingBook`) is staged alone and activated by the atomic pointer
switch. The prior book stays pinned as a retained recovery copy, and nothing
is merged.

Final verification:
- 151 unit tests and 216 Chromium/Firefox development checks (with coverage)
  passed. The new replacement journeys then passed 5 repeated runs in both
  browsers after a test-locator race was fixed. 22 production offline checks
  passed.
- The combined coverage gate passed (critical 95.82% lines, 90.36% branches;
  overall 95.09% lines).
- The formatter, lint/boundaries, strict TypeScript and the production build
  passed.

See `docs/adr/0013-verified-book-replacement.md` and `docs/reviews/ticket-14.md`.
