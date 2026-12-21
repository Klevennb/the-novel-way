# Remove a trashed book permanently only on confirmation, and only its own rows

Accepted December 21, 2026 for bookshelf ticket 11. Database 7, library
entry 2, book 13, document 1, backup 6 and transfer 5 are unchanged.

## Context

Book Trash keeps a whole library entry (ADR 0035). Authors also need to free
a novel they no longer want, but book data is irreplaceable. Entries can share
picture and cover files with independent imported copies, retained legacy
recovery records and interrupted stages, and those records can carry the same
portable book identity as the entry being removed.

## Decision

**Eligibility.** A novel can be removed only after `TRASH_RETENTION_DAYS`
(30) of elapsed time in Trash: `now >= trashedAt + 30 × 24 h`. Exactly 30
days is enough. Elapsed time, not calendar days, keeps the boundary the same
in every time zone and across daylight-saving changes. Until then Trash shows
the date removal becomes available. Nothing is ever removed automatically.

**Confirmation.** **Remove permanently** opens a modal dialog naming the
novel and the irreversible scope. Cancel has focus by default; Escape, Cancel
and closing change nothing. The confirmation carries the `trashedAt` value it
showed.

**Recheck in the committing transaction.** `BrowserBookTrash.remove` rereads
the entry and its editing control inside one read-write transaction over every
store, using the injected clock. It refuses when the entry is missing, no
longer trashed, trashed at a different time than the author confirmed (a
restore and a later move to Trash), not yet eligible, or controlled by a tab.
A concurrent restore therefore either completes first and the removal is
refused, or finds the entry gone.

**Scope.** In the same transaction, delete only what the entry exclusively
owns:

- its catalog row (summary, last-opened time and last-edited chapter),
- its head and editing-control rows,
- every `books`, `recovery` and `stages` record whose association names the
  entry, and those associations,
- its reading and print rows keyed `[entryId, bookId]`, and, for the original
  slot entry only, the rows keyed by its bare portable book ID, which no other
  entry reads.

After the commit, its backup-reminder key in local storage is removed, and the
slot entry also removes the pre-library reminder.

Records associated with another entry or with legacy recovery are kept, even
when their portable identity matches. If any association cannot be read, or
another entry's head points to a dataset the entry owns, nothing is removed.

**Pictures and covers are not deleted.** Removal deletes no asset bytes. The
existing explicit storage cleanup reclaims a file only after a scan of every
dataset, recovery record and stage finds no reference and its 24-hour grace
period has passed, and refuses entirely when any reference is unreadable. A
copy's pictures and cover therefore survive the removal of another copy.

**Late commands.** Entry IDs are never reused. `BookContext` throws
`BookMissingError` when a selected entry's row is absent, so every adapter
refuses commands for a removed entry instead of retargeting another book or
recreating it. Book pages show **This novel is not in your library** with
links to the bookshelf and Trash. A writing tab pauses with its draft
available for download.

## Consequences

- Removal is irreversible in the browser. A novel must be restored before it
  can be backed up, so the dialog says to restore it and download a full
  backup first to keep a copy.
- Space used by a removed novel's pictures is freed only when the author runs
  storage cleanup, and only for files nothing else uses.
- A trashed slot entry whose head dataset is associated with unreadable legacy
  recovery keeps that dataset. Creating a first novel in an otherwise empty
  library would then fail without changing anything, because the slot row is
  still occupied. This is preferred over deleting a record whose ownership
  is unproven.
- Links to an entry ID that never existed now show the same missing-novel
  state instead of a storage error.
