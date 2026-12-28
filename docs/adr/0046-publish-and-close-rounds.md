# Publish a confirmed copy as content-addressed parts, and close rounds explicitly

Accepted December 27, 2026 for beta reading ticket 04.

[ADR 0043](0043-local-round-preview.md) prepares a round's copy locally.
[ADR 0045](0045-author-access-and-recovery.md) gives a browser control of a
shared book. This ticket joins the two. An author confirms a prepared copy
and publishes it as a round's first version. The author can run several
rounds of one book at once, view each copy as the service holds it, and
close a round. Readers arrive in ticket 05. No round has readers yet, so the
confirmation says that nobody can read it until they are invited.

## What the author confirms

**Review and publish…** appears beside **Cancel** once the browser controls
the book's rounds. It checks the round's name, which must be unique among
the book's published rounds, ignoring case and surrounding spaces. It also
checks that at least one chapter is chosen. It then plans the upload, which
reads every selected picture file. A missing picture, or a chapter or
picture larger than the service accepts, stops the review and says why. The
confirmation lists:

- the round's name;
- the chapters, in reading order;
- what readers receive: chapters, words, pictures, footnotes and sources;
- the readers, none yet;
- the permissions: read only, private feedback and disabled PDFs.

**Back to editing** sends nothing.

The confirmation holds the prepared copy itself, the plan built from it and
a new round ID. Editing the draft's name or chapters discards it. A change
to the book from another tab does not discard it. **Publish round** reloads
the book and prepares the copy again. If anything differs from what was
confirmed, nothing is uploaded. The page shows the new copy and asks for a
fresh confirmation. Only the confirmed copy is ever sent, so unreviewed
content is never substituted. Picture files are immutable by asset ID, so
the bytes read for the plan are the ones previewed.

## How a copy is stored

A version is a **manifest** of content-addressed parts, as in the pilot
([ADR 0044](0044-free-tier-pilot.md)):

- **Chapters.** Each chapter is the JSON of its reader projection: its ID,
  title and reader blocks. It is named by the SHA-256 of those bytes and
  stored in D1. Its place in the manuscript and its word count are kept in
  the manifest, so inserting a chapter re-uploads nothing else.
- **Pictures.** Each picture is its display rendition (JPEG or PNG), as the
  Reader view shows it. It is named by the SHA-256 of its bytes and stored
  in KV under `rounds/<round>/<sha256>`.

The manifest also holds the book's title and the round's settings, which are
fixed for now. A version is limited to 256 KiB of manifest, 1.9 MB per
chapter and 20 MiB per picture. The service checks every part's media type,
declared size and hash, and accepts only parts the manifest names.

Parts are scoped to their round. The same picture in two rounds is stored
twice, so no round can read, or reveal the existence of, another round's
parts.

## Publishing cannot expose a partial copy or duplicate a round

Publishing makes three kinds of request:

1. `PUT /v1/books/:book/rounds/:round` creates the round in the `uploading`
   state with its manifest, and answers with the parts still missing.
2. `PUT …/parts/:sha256` uploads each missing part.
3. `POST …/publication` opens the round.

The browser chooses the round ID when the author confirms. Repeating the
creation with the same name and manifest finds the same round, and the same
ID with anything else is refused (`round-exists`). Retrying after a failure
or a lost answer therefore sends only what is missing, and never makes a
second round.

The publication is one conditional update. It opens the round only if every
part the manifest names has arrived and no other published round of the book
has its name. Readers can never see a partial copy, and a repeated request is
harmless. A picture's bytes are written to KV before its row, so a row always
means the part is complete.

An `uploading` round is invisible to readers. After a reload the page no
longer has the plan, so the dashboard shows the round as **Upload not
finished**, offering **Discard unfinished upload**. Discarding first marks the
round `discarding`, which stops it from being published while its pictures
are deleted. A part uploaded meanwhile is removed again. An interrupted
discard is finished by repeating it. Published rounds cannot be discarded.
Archiving and removing them belongs to ticket 25.

## Closing

**Close round…** opens an inline warning. It explains that closing ends all
reader access to the round, including withdrawing feedback, and that the
author keeps the online record. It also says that the book and other rounds
do not change. Only **Close round** then closes it, with
`POST …/closure`. Closing is idempotent, and concurrent closures agree on one
closing time. A closed round is never reopened by a repeated publication.
Reopening and deadlines are ticket 06.

Every reader route that ticket 05 adds must refuse a round that is not
`open`. No reader route exists yet, so that refusal cannot be tested until
then.

## The author's record

`GET …/rounds/:round` returns the round and its manifest. `GET …/parts/:sha256`
returns one part. Both require a grant for the round's own book; a round of
another book is not found. **View published copy** fetches every chapter. It
checks each one against its hash and validates it against a strict schema of
reader blocks. A chapter must be the one the manifest names and may show only
pictures the manifest lists. A damaged or mismatched part is refused, never
shown. Pictures are fetched with the grant and shown from object URLs. The
copy renders with the same preview as the local draft, so the author sees
exactly what readers will. It is read only from the service, so later
writing, reordering, removal and picture edits never appear in it. It is
available after a reload, after recovery in another browser, and after
closing.

Part responses, like every response, are `private, no-store`. They are also
`nosniff`, `attachment` and sandboxed by a `default-src 'none'` content
security policy, so a stored part can never run as a page.

## Schema

`service/migrations/0002_rounds.sql` adds `name_key`, `state` and
`closed_at` to `rounds`, a unique index on published names, and three tables:

- `versions`: each manifest with its hash, counts and publication time;
- `version_parts`: the parts each version names;
- `round_parts`: the parts each round has received.

Migration 0001's `rounds` table had no route that could add a row, so it is
extended rather than rebuilt, and no data could be lost. The service now
binds a KV namespace, `PICTURES`, beside D1.

## Testing

- `npm run test:service` covers the following:
  - publishing, reading back and recovery in another browser;
  - interrupted uploads and lost answers, finished by one retry;
  - refusal of reused IDs and duplicate names;
  - strict part checks;
  - grants for other books;
  - reads across rounds;
  - tampered parts;
  - closing, including concurrently and against publication;
  - discarding, including pictures shared between rounds.
- Unit tests cover the upload plan, including deterministic hashes, inserted
  chapters, missing pictures and oversize chapters. They also cover the
  published-copy schema and the round client.
- The browser journeys in `sharing-rounds.spec.ts` cover the following:
  - confirmation and cancellation;
  - two simultaneous rounds;
  - duplicate names;
  - a frozen copy after rewriting, reordering and removing chapters;
  - closing, which leaves the other round and the book unchanged;
  - a stale confirmation;
  - interrupted uploads, retried and discarded after a reload;
  - recovery in a browser without the pictures;
  - an anonymous part read, which is refused.

## Consequences

- Ticket 05 adds reader links. It must check `state = 'open'` on every reader
  request, including picture reads, and serve the version's parts with the
  same headers.
- Ticket 18 adds later versions as more `versions` rows. Unchanged parts are
  already stored, so a revision uploads only what changed.
- KV writes, one per picture, count against the Free plan's 1,000 a day.
  Ticket 27's budgets must count them.
- Removing a published round is ticket 25. Until then, closed rounds keep
  their parts on the service.
- Settings are fixed at private feedback and disabled PDFs. The manifest
  schema accepts only those values, so later tickets widen it deliberately.
