# Keep reading, print and progress with their local library entry

[ADR 0030](0030-bookshelf.md) supersedes the omitted-selection fallback.
Book pages now require an explicit entry.

Accepted December 18, 2026 for bookshelf ticket 03. This supersedes the
temporary presentation keys in ADR 0028.

Two copies of one book can have the same portable identity, revision and
chapter IDs. Each page captures its local entry once. Explicit links keep
the entry and any fragment, including when opened in a new tab. An omitted
selection retains the original slot for existing links. An invalid explicit
selection fails without opening that slot.

Read-only pages load through the bound repository without claiming control.
Each page owns its print workspace and service. Asynchronous layout reads,
picture preparation and PDF generation therefore stay with the page that
requested them. The canonical projections, layout rules, print keys and
word counts are unchanged.

IndexedDB accepts array keys on the existing `id` key path. Using
`[entryId, bookId]` isolates copies and keeps older settings separate if
compatibility replacement changes the book inside an entry. Array keys
cannot collide with legacy string IDs. Only the original slot reads a
portable-ID row when no tuple exists. The first save writes the tuple
without deleting the legacy value or requiring a database upgrade.
Reading and print writes check the entry and portable identity in the same
transaction. Backup capture and activation use the same keys, including
first restoration into empty storage, when registration supplies the ID.
