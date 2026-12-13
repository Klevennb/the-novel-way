# Local library entries with identity separate from the portable book

Accepted December 12, 2026 for bookshelf-dashboard ticket 01. Database 7 and
library entry version 1. Book 12, document 1, word count 1, backup 5 and
transfer 4 are unchanged.

**This supersedes the single-active-book product constraint** of
[ADR 0008](0008-starting-template-onboarding.md) ("racing or repeated
submissions cannot ... add a second book") and
[ADR 0013](0013-verified-book-replacement.md) ("starting another book replaces
it"). The app will keep several independent books in one browser. Both
decisions still describe the behavior shipped today: this ticket adds the
storage and contracts only, and creation still refuses a second book until
the bookshelf tickets enable it. ADR 0013's protection is not weakened for
actual restoration. Restoring over an existing book will still require a pinned,
verified safety copy, a matching revision and editing control. Only the use of
replacement to _start_ a book is retired, in favor of adding a library entry.

## Two identities

A **library entry** is a local catalog record with a stable random ID
(`entry.id`). The **portable book identity** (`book.id`) travels inside
backups and transfers. They are deliberately different. Importing the same
backup twice will create two entries holding the same portable book, and
neither may overwrite or read the other's local state. Entry IDs are never
derived from book IDs, titles or ordering, and are never reused.

Each entry record (`library` store, keyed by entry ID, validated by
`libraryEntrySchema`) holds:

- `storageKey`: the key of the entry's own head row (`heads`) and
  editing-control row (`control`). Ownership and generation fencing stay per
  entry.
- `bookId`: the portable identity of the book in that head, or `null` when the
  head dataset cannot even be read. Its content is still preserved.
- `registeredAt` and `origin` (`migrated`, `created` or `restored`).

**The legacy slot.** Before this ticket, the single head and control rows used
the key `"active"`. The migrated or first-created entry keeps
`storageKey: "active"`, so the compatibility entry points
(`BrowserWritingRepository`, `BrowserBackupRepository`, `BrowserRestorePoints`,
reader/print/progress pages) and the library resolve the very same rows. No
second head or control record exists that could diverge. Later entries will use
their own entry ID as `storageKey`. More than one entry claiming `"active"`, or
an unreadable catalog where the slot entry may be hiding, is refused rather
than guessed.

## Record associations

History and stages remain in shared stores, so ownership is recorded beside
them (`associations` store, key `<store>:<recordId>`). No book, restore point or
stage payload is rewritten. An association is either
`{ kind: "entry", entryId }` or `{ kind: "legacy", reason }`. One pure rule
(`classifyRecord`) reads only the record's portable book ID, never validating
or converting its content:

- the entry's portable book → that entry;
- another portable book → legacy `other-book` (earlier replaced books and
  cross-book safety copies);
- an unreadable envelope → legacy `unreadable`;
- no current book at all → legacy `no-current-book`.

Legacy records are preserved and remain visible to the existing recovery
views. They are **not** turned into bookshelf entries, and later tickets must
not show them as another book's history. The migration associates every
`books`, `recovery` and `stages` row. Afterwards the compatibility writers keep
associations current in the same transaction as their change. They associate
new restore points and safety copies, associate and dissociate stages, and
dissociate removed or expired points. Activation (restore, replacement, storage
upgrade, import into an empty installation) re-associates records relative to
the slot's new book, so a replaced book's history becomes legacy `other-book`.
Records owned by a different entry, or with an unreadable association, are
never reassigned.

## Planned entry scope

Each entry will scope its own:

- **heads and ownership:** done, by `storageKey`.
- **history and stages:** done, through associations.
- **presentation settings:** planned, ticket 03. Reading state and print layout
  are keyed by portable book ID today. They must move to entry-scoped keys
  before a second copy of one book can exist.
- **catalog summaries:** planned, tickets 02–03. These are rebuildable title,
  word count and last-edited summaries, updated in the same transaction as
  saves.
- **backup reminders:** planned, ticket 02. The single `localStorage` request
  record is matched by portable book ID and must become per entry.

Inventory of single-book assumptions still to migrate: the `"active"` head and
control lookups in `WritingDatabase`; `BrowserWritingRepository.create`
refusing a second book; `BrowserBackupRepository` activation switching the slot;
`BrowserRestorePoints` reading the slot; `reading` and `print` rows keyed by
book ID; the backup-request and onboarding/replacement `sessionStorage` keys;
and the unparameterized `writing.html`, `reader.html`, `print.html` and
`progress.html` links.

## Migration

Database 7 adds `library` and `associations` additively. The upgrade runs
inside IndexedDB's version-change transaction. It registers the book in the
`"active"` head exactly once (`origin: "migrated"`), without touching its raw
payload, picture references, revision, control generation, reading or print
rows. It then associates retained records. A throw, interruption or quota
failure aborts the whole transaction. The database stays at version 6 with
nothing changed, and the next open retries from the start. Registration is
also idempotent at runtime: if a head ever lacks an entry, the next
association-writing command registers it (`ensureSlot`) instead of adding a
second one. Installations without a current book register nothing, and their
retained records become legacy `no-current-book` until creation or activation
registers an entry. Registering an existing book never authorizes converting
its manuscript. ADR 0025's explicit content-schema upgrade still applies.

## Compatibility and fencing

`STORAGE_VERSIONS` gains `database: 7` and `library: 1`. An open tab from the
previous build is notified of the version change and closes, and it can no
longer reopen at version 6 (`VersionError`). So it cannot write the old layout
after the new stores exist. It keeps its in-memory draft and recovery actions.
The offline worker's compatibility preflight now also refuses library entry
versions newer than it understands, alongside the existing book version checks.

## Consequences

- Restore-point retention, staging and pinning now read the catalog. An
  unreadable catalog stops those commands with a preserved-data message
  instead of risking a duplicate slot entry. Ordinary saves do not read it.
- The pre-existing refusal of history or staging when an unknown recovery
  record is present is unchanged.
- No UI changes. `BrowserBookLibrary` exposes `entries()` and `find()`. The
  bookshelf, creation of further books, entry-scoped reader/print keys and
  covers are later tickets.
