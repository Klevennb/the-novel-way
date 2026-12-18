# Bind authoring and recovery to a local library entry

Accepted December 12, 2026 for bookshelf-dashboard ticket 02. Database 7,
library entry 1, book 12, document 1, backup 5 and transfer 4 remain unchanged.

## Context and decision

ADR 0027 separated local entry identity from portable book identity. Authoring
and recovery still resolved the global active head, so selecting another entry
could redirect delayed operations or expose another copy's history. These
adapters now each bind to an explicit entry ID through `BookContext`.
Writing accepts the ID as its optional third constructor argument; backup and
restore-point options accept `entryId`, and pictures accept it as their optional
second constructor argument.

Compatibility constructors without an ID resolve the legacy-slot entry once.
They still address the same head/control rows used by the current single-book
UI. A missing explicit entry fails rather than falling back to another book.
Creation still refuses an additional book until ticket 05. The writing entry
point accepts an `entry` query parameter; propagation through other views and
bookshelf routing belong to tickets 03 and 04.

**Binding follows commit.** A first restore may create an entry inside its
activation transaction. The adapter binds only after commit, so an aborted
activation cannot cache a nonexistent ID. Compatibility registration of an
uncatalogued legacy head also binds after its transaction succeeds. A bound
repository cannot change entries. Creation also binds after commit, before
the first notification. An explicitly empty entry ID fails closed.

Persisted selection metadata is checked transactionally: storage keys must be
unique and obey the entry-key rule, and a head's dataset association must name
that entry. A portable ID match is insufficient because independent copies
share it. Inconsistent pointers fail without claiming or overwriting another
entry. Unreadable legacy head content remains downloadable for recovery.

## Authoring and recovery

Writing reads its entry's head and ownership inside the save transaction.
Revision and generation fencing remain authoritative; notifications carry entry
IDs and prompt inspection, with polling/focus checks retained. Picture bytes
remain globally immutable and shared; insertion checks its bound entry and
does not modify any book snapshot itself.

Recovery uses associations rather than portable IDs to select records.
Checkpoint retention and limits apply per entry. Removing a restore point
resolves its portable recovery ID only among that entry's records. Imported
recovery payload IDs can coincide across entries: the second stored row then
gets a distinct storage key without rewriting the payload or the other entry.

New stages belong to their **destination entry**, even when the incoming book
has a different portable identity. This supersedes ADR 0027's classification
of new runtime stages by incoming identity. Activation rejects a foreign
stage, rechecks the saved baseline and editing control, verifies assets,
switches only its own head, and advances only its own ownership generation.
Fresh restore previews flush pending writing and capture the destination
snapshot and editing control before confirmation. Staging rechecks both
before pinning the safety copy, so changes during review require a new preview.
Safety copies still preserve the exact raw schema. A stage made in an empty
installation remains legacy `no-current-book` until first activation.

After replacement, prior datasets and restore points become explicit legacy
recovery instead of entering the selected book's history or new backups. The
backup UI exposes **Earlier books and legacy recovery** separately, including
a read-only diagnostic for unsupported records. Reviewing an old unowned stage
creates a fresh stage against the selected entry; it cannot guess a destination
or bypass its captured baseline. Raw unreadable records remain untouched.

Full-backup and JSON codecs are unchanged and receive selected-entry records.
During compatibility, reader/print settings for the legacy slot retain their
portable-ID keys; explicitly addressed non-legacy entries use entry-ID keys.
Ticket 03 must migrate those consumers before copies are available in the UI.

## Rebuildable catalog metadata

A library row may additionally contain `summary`, outside its unchanged
version-1 `payload`. Its separate validator covers revision, portable book ID,
title, author, canonical manuscript words, optional goal target, and nullable
edited time. The browser adapter derives this through the book feature's
public interface; the library domain contract has no persistence dependency.

Creation, saves and activation write the summary in the same transaction as
the canonical change. A quota error rolls both back and retains the session's
draft. Opening, claiming, releasing and checkpointing never change edited time.
Legacy entries can lack a summary until an authoritative write; historical
edit times are not fabricated. Activation of an unchanged canonical snapshot,
including a schema-only upgrade, preserves a validated edit time for the
previous revision or leaves it unknown. Summaries can be rebuilt from saved content.
No stores, indexes, payload versions or portable formats change.

Backup-request reminders use entry keys in local storage. Only the legacy-slot
entry may fall back to its old request record; a copy with the same portable
identity cannot inherit it. Replacement setup drafts also remain entry-scoped.

## Preservation and delivery

Cleanup remains global and conservative: all stored datasets, recovery records
and stages protect referenced assets, and unreadable data stops reclamation.
No migration removes manuscript content or evicts data to admit an import.

Real IndexedDB tests cover independent copies, ownership, scoped checkpoints,
foreign-stage rejection, interrupted restoration, catalog rollback, and draft
recovery. Compatibility assertions inspect the explicit legacy boundary for
old replaced books rather than expecting them inside the current export.
