# Read a published version through a personal link

Accepted December 28, 2026 for beta reading ticket 05.

A personal link grants one named reader access to one beta reading round.
It works across devices without sign-in. A name alone never grants access.
This extends the [author grant](0045-author-access-and-recovery.md) and
[published copy](0046-publish-and-close-rounds.md) decisions.

## Creating an invitation

The author chooses an open round and enters the reader's name. The browser
generates a reader UUID and an independent 32-byte secret, then sends
`POST /v1/books/:book/rounds/:round/readers` under the book grant. A
conditional insert requires the round to belong to the book, be open and
have a published version. A retry with the same identity, name, round and
secret returns the same invitation. A conflicting request fails.

D1 stores the reader's identity, name, invitation time, version and a
unique SHA-256 hash of the secret. The dashboard reports an invitation
count. The only time the author can copy the link is in the invitation
dialog. Neither book files nor recovery keys carry it.

## Reading and reconnecting

The link targets `/beta-reader.html` with the secret in the URL fragment.
The app host never receives the fragment. The reader page clears it from
the address bar, retains the secret in memory and sends it only as a
bearer credential to the configured service. The original invitation is
needed again after a reload. Both parties see what anyone holding it can do.

- `GET /v1/reading` returns the reader's identity and name, round ID and
  name, version, optional closing date and that version's manifest. The
  date is null until scheduled closure is available.
- `GET /v1/reading/parts/:sha256` joins the reader's published version to
  its parts. A hash alone grants nothing. The service checks for closure
  on every read and again after loading picture bytes from KV. A closed
  round discloses only the refusal. Unknown credentials cannot distinguish
  a closed round from an invalid invitation.

The browser checks hashes and validates chapter content in the same way
as the author's published-copy viewer. Chapters load on demand. Text is
visible while pictures load. The current chapter and picture URLs stay in
memory during an outage. Navigation pauses until a successful access check.
Responses from an earlier connection cannot restore a chapter after denial.
A refusal clears the page and releases the picture URLs.

## Privacy and local state

The reader page has no bookshelf, writing tools, PDF controls or access
to book storage. It reuses the scrolling reader's settings, markers,
semantic positions and save session. Preferences and place are keyed in
local storage by reader, round and version, outside the writing database.
Clearing site data forgets the place. Opening the original link restores
the identity. No reading activity is submitted.

Only the current chapter is kept locally during this session. Returning
to a chapter or opening another device fetches it again. This costs more
requests than retaining previously read parts across visits in the
[free-tier model](0044-free-tier-pilot.md). The pilot must account for
those reads and enforce budgets before deployment. Keeping a persistent
copy of private text and pictures would need a separate retention decision.
