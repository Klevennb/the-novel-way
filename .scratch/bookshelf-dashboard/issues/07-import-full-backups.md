# 07 — Import full backups as independent books

**What to build:** Use Import novel at the upper right of the bookshelf to preview a full backup and add its book without replacing any existing entry. Provide the shared import flow that JSON support will extend.

**Blocked by:** 05 — Create and reopen multiple books.

**Status:** ready-for-agent

- [ ] Add the secondary Import novel action and a working full-backup file-selection/preview flow using the existing bounded archive validation, supported-version rules, hashes, and picture verification.
- [ ] Preview the incoming book's identity, title, chapter count, and relevant media summary before adding it. Canceling or rejecting the file leaves existing entries untouched.
- [ ] Detect matching portable book identities across local entries. Offer Open existing novel or Import as a separate copy; give independent copies a clear, non-confusing imported-copy title.
- [ ] Give every imported copy a distinct local entry identity while preserving its internal document references. Writing ownership, settings, history, and future saves remain independent even when portable identities match.
- [ ] Stage and activate the complete entry, associated recovery history, pictures, and settings before publishing its card. Never switch another entry's head to the imported book.
- [ ] Retain immutable-asset collision checks and explicit interrupted-stage recovery. Conflicting picture bytes, quota faults, unknown versions, or failed activation cannot overwrite stored assets or leave a partial usable card.
- [ ] Keep Restore existing book a separate explicit action using its selected-entry preservation and revision checks; the homepage import flow never implies replacement.
- [ ] Provide reusable import preview, duplicate-resolution, and atomic-addition application boundaries for ticket 08. Recognize entry availability explicitly so ticket 10 can add trashed-match handling without guessing identity from titles.
- [ ] Browser/IndexedDB tests verify full-data round trips, independent copies, duplicate choices, cancellation, malformed files, interrupted imports, hash/collision failures, and byte/content preservation of existing books.
- [ ] Document supported imports and update offline delivery for introduced UI. Run formatter, lint/boundary checks, type checking, relevant tests, and production build.
