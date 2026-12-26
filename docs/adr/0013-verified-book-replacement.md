# Start another book only from a verified external backup

[ADR 0031](0031-additive-creation.md) supersedes the requirement to replace a
novel when starting another. [ADR 0033](0033-additive-import.md) also permits
adding a separate copy. Existing replacement safeguards still apply when
replacing the contents of a selected entry.

Accepted December 9, 2026 for ticket 14. No database, book schema, document,
count or backup format version changes.

**Only a package the author selects back can authorize replacement.** The
author downloads a full `.novelway` backup and then chooses that file. The app
decodes it with the normal full-backup admission rules and compares it with the
stored book. The pure `verifyReplacementBackup` passes only when the package
holds the active book's exact saved revision. Both sides are compared in their
validated, normalized form, so legacy books compare consistently. The package
must also hold byte-identical metadata (both SHA-256 hashes) for every picture
that book uses. A download request alone, a package of another book, an earlier
revision, a corrupt file or anything that is not a full backup (including the
future picture-free JSON transfer) is refused. Retained recovery copies are not
required in the package. They stay in local storage and are never pruned, and
requiring them would invalidate a backup after every failed attempt, because
each attempt pins another safety copy.

**Verification is bound to a revision and rechecked atomically.** A verified
result carries the saved book it matched. `BackupRepository.stage` accepts an
optional `expected` saved book. It compares that book with the active one in
the same transaction that pins the safety copy, and fails with
`OutdatedBackupError` before pinning anything if they differ. The existing
baseline checks in the staging and activation transactions then refuse any
change that lands later. Edits made after verification therefore always stop
the handoff, and they are kept. The view rechecks the stored book after any
failure. It discards a verification that no longer matches and asks for a new
download, so a stale verification can never be reused.

**The new book uses the restore handoff unchanged.** `startAnotherBook` builds
the chosen template book. It refuses any book with writing, activity or trash
(`isNewWritingBook`, shared with first-time creation), stages it alone as
`{ active: { revision: 0, book }, recovery: [] }` and activates it. Activation
switches the single active pointer, advances the local revision and ownership
generation, and fences old writers. Nothing is merged: the prior book survives
only as the pinned safety copy and in the author's verified file. A failure at
any step (insufficient space, a fault, an interrupted page or failed
activation) leaves the prior book active. An interrupted stage remains
reviewable with the existing restore candidates.

**The current book stays usable during setup.** The new-book form is the
onboarding form, extracted as `mountStartingBookForm` with its own element IDs
and labels. It is mounted in a separate "Start another book" panel only after
verification, while the writing surface stays editable. The handoff itself
reuses the restore guard: flush, refuse unsaved editor work, and make the
writing surface inert until reopening. The panel is shown only while a writable
book is open. The setup draft is kept in its own session-storage key, so it
survives a reload or a failed attempt. It is temporary setup, not book data.

Consequences: each attempt pins a safety copy, so repeated failed attempts
retain several identical copies until retention management (ticket 26).
Verification compares metadata, not picture bytes, against storage. The bytes
in the package were hashed on decode, and stored assets are immutable. Native
dialogs and file inputs are the only confirmation surfaces. A JSON transfer
(ticket 15) must not satisfy this workflow.
