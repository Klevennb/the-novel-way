# Keep trashed books whole and refuse every command for them

Accepted December 20, 2026 for bookshelf ticket 10. Library entry version 2.
Database 7, book 13, document 1, backup 6 and transfer 5 are unchanged.

## Context

Authors need to take a novel off the bookshelf without losing it. Every
book's data is bound to its library entry (ADR 0028), and the bookshelf,
reader, print, progress, writing, backup and restore paths all resolve that
entry through `BookContext`. Earlier builds, open tabs and delayed saves must
not be able to keep writing to a book after it has been removed.

## Decision

**Trash is a state of the entry, not a move of its data.** Library entry
version 2 adds a required `trashedAt` (ISO time or `null`). Moving to Trash
writes only the entry payload and its editing-control row. The head, dataset,
history, stages, reading and print rows, last-edited chapter, catalog summary
and cover all stay exactly where they were. Restoring clears `trashedAt` and
returns the same entry identity. Neither command is an import, a restoration
of a backup, or a writing event: revision, edit time and opening time do not
change.

Version 1 rows remain valid and mean "not trashed". They are not rewritten
just to upgrade them. New entries are written as version 2.
`STORAGE_VERSIONS.library` becomes 2. An earlier build reads a version 2 row
as unreadable, and the offline worker's existing preflight refuses newer
library versions, so an older app fails closed instead of writing into a
trashed book.

**One fence.** `BookContext.entry()` throws `BookInTrashError` for a trashed
entry unless the context was explicitly created with `"include"`. Only the
Trash commands and catalog summary rebuilding use that option. Every other
command, including writing, claims, inspection, pictures, reading and print
settings, backups, restore points, transfers and restoration, is therefore
refused through the same check. Book pages show an explicit **This novel is
in Trash** state with links to Trash and the bookshelf. They never open
another book. An open writing tab pauses with its draft intact.

**Coordinate with editors by refusal.** Both commands reread the entry and its
editing control in the committing transaction. Moving to Trash is refused
while any tab holds editing control, because that tab's pending work could not
be saved afterwards. Both commands advance the control generation with no
owner, so an observation taken before the change cannot claim control or save
after it, including after a restore. The Bookshelf action now awaits the
release of editing control after a safe flush. Leaving a book this way makes
it available to move to Trash. A crashed tab's stale ownership is cleared the
usual way: open the novel, take control, then return to the bookshelf.

**Listings.** The catalog is read once and split: the bookshelf, and so
search, lists only untrashed entries; book Trash (`/trash.html`, precached
offline) lists trashed entries, most recently trashed first. Unreadable entry
rows stay on the bookshelf as unavailable cards, because their Trash state
cannot be known. They offer no Trash action.

**Imports.** Duplicate detection already considers every entry. A match in
Trash is reported as such, with a link to Trash instead of **Open existing
novel**. **Import as a separate copy** still adds an independent entry and
leaves the trashed original unchanged. Copy titles avoid trashed titles too.

**Cleanup.** Picture and cover reachability scans every stored dataset,
including trashed entries' heads, so nothing a trashed book references can
be reclaimed. Nothing is deleted or expired by this decision. Permanent
removal is ticket 11.

## Consequences

- The writing page's Bookshelf action releases editing control. A reader page
  reached from the writing header still relies on the unload release.
- A tab holding stale editing control blocks Trash until it is taken over or
  released. This is deliberate. The refusal names the remedy.
- Restoring rewrites the payload as version 2 with `trashedAt: null`, so an
  earlier build cannot open a restored entry either. Its data remains intact
  for a compatible build.
