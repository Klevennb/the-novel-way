# Keep writing data separate from disposable experiments

Accepted for ticket 04. Use a dedicated `the-novel-way-writing` IndexedDB database, separate from all phase-0 fixture databases. Existing experiments retain their original contracts and continue to exercise editor, media, and staged-restoration behavior. No fixture-to-production migration is performed or implied.

Database version 1 contains one `books` row keyed by `active`, with an envelope `{ revision, book }`. Book schema version 1 contains stable book/chapter/block identities, creation instant, fixed reporting timezone, canonical document version 1, count-algorithm version 1, and activity operations. All fields commit in one transaction with an expected revision check. A retry of an already committed identical snapshot returns its existing revision, without duplicating activity. A stale differing snapshot is rejected and retained in memory for recovery.

This deliberately small snapshot boundary makes the first chapter and its activity atomic without designing later multi-chapter/media storage prematurely. It rewrites a snapshot per edit; larger books and history may require narrower records or batching. Such changes require versioned, preservation-tested migrations rather than changing the existing record silently.

Each edit captures its ID, UTC instant, reporting date and before/after count before it queues. Saves serialize without dropping operations across midnight. A failed commit stops draining; subsequent edits remain buffered until explicit retry. Recovery download includes the latest buffer even when persistence failed.

The first screen edits unformatted paragraphs only. Unknown schema versions, malformed activity, and semantic content that this screen cannot edit safely remain untouched in storage and open in recovery mode. Domain validation and counting consume the public editor-independent manuscript content contract. DOM presentation consumes the same injected application session that a later React screen can use.

No full backup, JSON transfer importer, restore history, offline startup, tab ownership, or navigation protection is claimed here; tickets 05–07 and 15/26/27 extend those capabilities.
