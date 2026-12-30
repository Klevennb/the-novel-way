# Admit general-link readers once per browser and round

Accepted December 29, 2026 for beta reading ticket 07.

An author can distribute one invitation to a group without letting readers
act as each other. [Personal links](0047-personal-links.md) still work in
the same round. The general reader limit applies only to readers who join
through a general link, across all replacements.

## Keep invitation and reader credentials separate

The author generates a random secret and sends it with the book grant to
`PUT /v1/books/:book/rounds/:round/general`. D1 keeps only its hash.
The dialog shows the link once. As with personal links, a URL fragment
keeps the secret out of requests to the app host. The page removes the
fragment before contacting the service.

`GET /v1/general` accepts the general secret and returns only the round ID
and whether the invitation is open, paused, full or replaced. The page can
explain a refusal before collecting a name. The invitation cannot read
the published copy. The reader page never opens the author credential store.

When a reader chooses to join, a transaction in a separate IndexedDB
database reserves a random credential for that service and round. Two
tabs get the same credential. If storage fails, no place is requested.
The page sends the credential and optional display name to
`POST /v1/general` under the invitation. Only the credential's hash is
stored on the service. A returning browser uses the saved credential to
open its own version through the ordinary reading routes, even after a
lost admission response. A saved credential alone cannot prove admission.

Each admitted reader has a UUID and a stable pseudonym within the round.
Display names may repeat and never authorize access. Clearing site data
loses the identity. Readers sharing one browser profile also share access.

## Enforce the limit when admitting

The service checks the current link, pause flag, capacity, round state,
[deadline](0049-round-deadlines.md) and published version in the insert
that assigns the pseudonym and takes the place. D1 serializes competing
writes. A unique credential hash prevents retries from taking another
place. No counter needs to be kept in sync with admitted readers.

Changing settings requires the current revision. The author cannot reduce
the limit below the number already admitted. Replacement preserves the
previous hash so the old link can identify the round for a returning
browser. Only the latest link can admit a new reader. Pausing or replacing
a link leaves individual credentials, personal links, versions and reader
restrictions untouched. Closing the round still denies every reader.
