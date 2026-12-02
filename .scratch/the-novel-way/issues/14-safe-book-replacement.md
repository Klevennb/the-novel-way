# 14: Start another book without losing the current one

**What to build:** Start another book only after verifying a restorable full backup of the current book and preparing the replacement safely.

**Blocked by:** 06: Download and restore a full book backup; 09: Create a book from a starting template.

**Status:** ready-for-agent

- [ ] Require the author to download a full book backup and select that downloaded package back for validation; a download request or picture-free transfer does not satisfy this requirement.
- [ ] Verify that the selected package preserves the current book/revision and required referenced assets; intervening edits invalidate the earlier verification and require renewed preservation.
- [ ] Keep the current book usable while the author chooses the new template and metadata, and retain a pinned safety copy before activation.
- [ ] Stage and validate the new book, then atomically switch the active dataset; expose only one active book and never implicitly merge books.
- [ ] Cancellation, invalid backup, insufficient space, interrupted setup, failed validation, or failed handoff leaves the prior book available.
- [ ] Test the verified-backup-to-new-template journey and failure injection around every handoff step, including edits arriving after backup validation.
- [ ] Run the formatter, lint, TypeScript checks, relevant automated tests and applicable browser journeys, and the production build; meet the project's coverage standards and update affected documentation. Extend available backup, JSON transfer, recovery, and offline checks for any newly persisted data or assets.
