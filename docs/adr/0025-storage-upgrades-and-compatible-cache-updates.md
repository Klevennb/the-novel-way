# Preserve the old book before explicit storage upgrades

The library and marker changes in [ADR 0027](0027-local-library-entries.md),
[ADR 0038](0038-inline-footnotes.md) and [ADR 0039](0039-citation-references.md)
extend the version checks below. The worker accepts supported positive integer
versions up to each book, library and document maximum. A chapter without
markers still uses version 1. Requiring the newest version would block
updates for books that never needed a content migration.

Accepted December 11, 2026 for ticket 27.

**Loading is read-only.** Known older schemas still normalize in memory through
the canonical validator, but the writing page opens them in a preserved,
read-only presentation. Only **Upgrade saved book** starts conversion. Reopening
after interruption never retries it automatically. This avoids an attempt flag,
another database store and a destructive launch loop. Database layout upgrades
remain additive and transactional.

**Reuse the staged handoff.** `upgradeStoredBook` compares a validated full
snapshot with the version the author reviewed, requests `pre-migration` safety
preservation, then stages and activates through `BackupRepository`. Staging
verifies picture hashes before writes, verifies the safety copy while the old
schema is readable, validates media references and fences the baseline and
editing control. Activation checks those again and switches the active pointer
atomically. Existing datasets remain. Safety copies now store the exact raw
snapshot; readers continue validating and normalizing it. No format changes.

An interruption before staging retains the original and pinned safety copy.
Failure inside staging rolls back that transaction. Failure during activation
retains the original, safety copy and committed stage, which the existing backup
panel can review and resume. An explicit retry may add another pinned copy;
nothing removes it automatically to gain space. Authors can download the original
JSON recovery copy or a full backup. Unknown content is never guessed or edited.

**Independent contracts.** `STORAGE_VERSIONS` records database 6, book 12,
document 1, word count 1, supported backup 5 and transfer 4 independently.
Validators remain authoritative. A database layout update does not imply book
conversion or cache activation.

Dexie may open a newer native database without an explicit version request.
The normal adapter rejects that version in a sticky readiness handler, before
application transactions, including automatic reopening after another tab's
version change. Diagnostic reading alone bypasses that adapter.

**Updates wait and check compatibility.** The generated worker never calls
`skipWaiting` or reloads a tab. Before installation completes, and again before
activation removes obsolete asset caches, it opens the existing database without
requesting a version, reads book/history/stage version envelopes and refuses
versions beyond this build's support. It aborts creation if no database exists.
Activation re-verifies assets before removing old caches. Semantic validation
still happens in the app before editing; the preflight is a conservative version
check, not a second book codec. Failed updates retain old caches and stored data.

**Durability is an author request.** The adapter reports persistent, best-effort
or unsupported storage, calling `persist()` only on a button press. Denial keeps
writing available. Errors are reported without blocking capacity information.
Persistence and local restore points do not replace an external full backup.
Quota failures retain the save-session draft and retry/recovery actions; cleanup
remains explicit.

**Diagnostic recovery is read-only.** When normal database opening fails, a
native IndexedDB diagnostic requests no version and reads all stores in one
transaction, including stored keys and binary picture bytes. It never upgrades,
deletes or rewrites records. It is separate from the validated full-backup format
and is not importable. Unknown books still offer their original JSON recovery
copy. Memory limits or denied access can prevent diagnostics; the UI asks the
author to preserve browser data and use a compatible application.

Diagnostics explicitly encode binary buffers and views, Blob/File, Map/Set,
dates, regular expressions, big integers, undefined and non-finite numbers.
Cyclic values and unsupported native types fail explicitly rather than yielding
a misleading partial download. These diagnostic encodings are not book formats.

**Stable origin.** Browser data and durability grants belong to an origin and
profile. A host, scheme or port change requires an explicit full backup from the
old origin and verified restoration at the new one. Cache updates never delete
book storage.
