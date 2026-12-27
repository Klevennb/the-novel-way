# Run the beta reading pilot on Cloudflare's Free plan, within budgets the service enforces itself

Accepted December 27, 2026 for beta reading ticket 01. The account owner
confirmed that the pilot account has no billing set up, so it has no
payment method that charges could fall on.

The [design](../design/beta-reading.md#operating-the-pilot) asks whether the
pilot can run for $0 a month on Cloudflare Pages, Workers, D1 and KV, for 25
authors and about 500 readers, without losing or exposing manuscripts,
feedback or unsent drafts. A prototype service and harness in
`experiments/beta-pilot/` answered that question. They ran locally under
Miniflare and against a deployment on a separate Free account. The app does
not import the prototype, and local writing never depends on it. The steps
to reproduce the runs are in
[the experiment notes](../experiments/beta-pilot.md).

## Decision

**The pilot is feasible at $0 on the Free plan, under conditions.** At the
planned scale, the busiest projected day uses at most 81% of any daily
allowance. Stored rounds fit for about 86 rounds at once. The platform's
own refusals, however, cannot be what keeps the service inside the free
tier, for three reasons:

- Some allowances were refused late.
- Some were not refused at all within 90 minutes.
- The per-request CPU limit was not enforced.

The hosted service must therefore:

1. **Enforce its own daily budgets** below each allowance, counted from the
   usage that D1 and KV report on every call. When a budget is spent, the
   service fails closed with a retryable refusal. This belongs in
   [ticket 27](../../.scratch/beta-reading/issues/27-operate-the-pilot-within-limits.md).
2. **Run only on an account with no payment method and a Free plan**, and
   never with paid products enabled. With no way to bill, an allowance the
   platform does not stop cannot become a charge. That is the only guarantee
   against overages. The platform's refusals are not one.
3. **Keep the shapes the measurements depend on:**
   - content-addressed parts, so a revision uploads only what changed;
   - readers keeping local copies of what they have read;
   - feedback idempotent by client ID;
   - private, uncacheable responses;
   - no logging.
4. **Change the backup format before archival relies on it**
   ([ticket 23](../../.scratch/beta-reading/issues/23-back-up-and-restore-rounds.md)),
   because today's app rejects a backup that contains rounds.

## What was measured

Cloudflare's first-party limits pages were read on December 26, 2026. The
URLs are listed in `experiments/beta-pilot/model/free-tier.ts`. The Free plan
allows, per account and per UTC day:

| Resource        | Daily allowance | Storage allowance                 |
| --------------- | --------------- | --------------------------------- |
| Worker requests | 100,000         |                                   |
| D1 rows read    | 5,000,000       | 500 MB per database, 5 GB account |
| D1 rows written | 100,000         |                                   |
| KV reads        | 100,000         | 1 GB                              |
| KV writes       | 1,000           |                                   |
| KV deletes      | 1,000           |                                   |

The documented CPU limit is 10 ms per request. Static assets on Pages are
free and do not count as requests.

The fixture is a synthetic illustrated manuscript of 150,000 words, in 50
chapters with 24 uncompressible pictures of about 470 KB each. A revision
changes 6 chapters and inserts one. The run shares a first version, a
revision and a questionnaire version. It then has 20 readers read
concurrently and answer every question. The author syncs and retrieves the
feedback, and the round is archived and removed. D1 reported the row counts
itself, and they matched exactly between Miniflare and the deployment.

| One action               | Requests | D1 rows read | D1 rows written | KV                 |
| ------------------------ | -------: | -----------: | --------------: | ------------------ |
| Share the first version  |       75 |          297 |             149 | 24 writes, 11.5 MB |
| Share a revision         |       76 |          331 |              13 | none               |
| Open a round as a reader |        1 |            3 |               0 |                    |
| Read a chapter           |        1 |            4 |               0 |                    |
| Read a picture           |        1 |            4 |               0 | 1 read             |
| Submit feedback          |        1 |            5 |               3 |                    |
| Author sync              |        1 |            2 |               0 |                    |
| Archive a round          |       87 |        1,190 |               0 | 24 reads           |
| Remove a round           |        1 |        1,229 |           1,204 | 24 deletes         |

On the deployment, 20 concurrent readers made 2,520 requests in 35 seconds
with no failures: a median of 184 ms, and 704 ms at the 95th percentile.
A chapter took a median of 144 ms. A picture took a median of 465 ms, and
6.9 s at worst. Publishing a version used up to 9 ms of CPU, the highest of
any route.

## What is projected

The projection multiplies the measured unit costs by the scenarios in
`experiments/beta-pilot/model/workload.ts`. Its assumptions are:

- 25 authors with 20 readers each;
- 3 versions a round;
- 51 submissions per reader per version, one per chapter and one overall;
- 2 stored rounds per author;
- authors syncing 48 times a day.

| Scenario                      | What happens                                                                                                        | Limiting resource                     | Share used | Headroom |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------: | -------: |
| Busy day                      | Every reader visits 3 times and reads 10 chapters. Every author shares a revision, 5 start rounds and 2 archive one | D1 rows written                       |        20% |    4.98× |
| Everyone starts at once       | All 25 authors share a first version the same day, and every reader reads and answers the whole book                | D1 rows written, then requests at 69% |        81% |    1.24× |
| Busy day without local copies | Readers refetch everything on each visit                                                                            | Requests                              |        33% |    3.03× |

Feedback, at 3 rows written per submission, drives D1 writes. Requests come
next, then KV writes, which reach 60% when 25 first versions are shared in
one day. Storage is limited by KV. Each round holds 1.79 MB in D1 and
11.5 MB of pictures in KV, so 50 stored rounds use 58% of KV and 18% of the
database. About 86 rounds fit.

These are projections, not measurements: no 500-reader day was run.

## What happens when allowances run out

The drill spent each allowance on the deployment on December 27, 2026, from
02:04 UTC. It used burn routes that only a `BURN=enabled` deployment
accepts. The results are in `docs/evidence/beta-pilot-exhaustion.json`.

| Resource        | Spent                | How the platform responded                                   |
| --------------- | -------------------- | ------------------------------------------------------------ |
| KV writes       | 1,000+               | Refused promptly: "KV put() limit exceeded for the day"      |
| D1 rows read    | 29.6 million+        | Refused about 25 minutes after the burn passed the allowance |
| D1 rows written | 200,000              | Never refused, at any check over the next 90 minutes         |
| Requests        | about 123,000        | Never refused: no error 1027 over the next 90 minutes        |
| CPU             | 65 ms on one request | Not enforced; the request completed                          |

`wrangler d1 info` reported only 4,580 rows written in the past 24 hours,
so the platform's own accounting lags. Once D1 reads were refused, only
queries that read rows failed. Creating a round, which only inserts, still
succeeded. An unknown credential still got its normal "not found" answer.

The prototype turns every storage refusal into the same answer: a `503`
with `storage-refused`, the operation and `retryable: true`, sent as
`private, no-store`. While refusals were active, and under injected faults
locally:

- **No private data leaked.** A refused read returned no manuscript text
  and nothing cacheable. A real invitation was refused at its lookup, before
  any content was read.
- **No partial round was published.** A refused picture or chapter upload
  stops the upload before publication. Publication itself is one atomic
  batch that requires every part. Locally, a refused publication stored no
  version even with every part uploaded.
- **Drafts survived with a retry path.** The reader's outbox saves a draft
  before sending. A refusal leaves it unsent with the message "Not sent.
  Your draft is saved on this device." Locally, a retry stored exactly one
  copy.
- **Caches and logs gave no way around access checks.** Every response is
  `private, no-store`. A later request without credentials got nothing.
  Observability and logs are off in the deployment, and a test checks that
  they stay off. Two `wrangler tail` captures, of 141 and 489 events,
  contained no secret, no credential, no manuscript text, no log line and no
  exception. Credentials and IDs in URLs appeared redacted. The captures do
  include each caller's IP address, city, postcode, coordinates and network.
  If logs are ever enabled, that is personal data to account for.

## Backup

A prototype full backup (`experiments/beta-pilot/backup/round-backup.ts`)
adds complete rounds to the book's backup:

- versions, questions and feedback;
- chapters and pictures, stored once by content hash.

Pictures the book still holds are referenced rather than copied. The book
part is read by the app's real `decodeBackup`, and the unit tests prove four
things:

- A full round round-trips.
- Older supported backups, including format 1, still restore.
- A damaged round is reported while the writing restores.
- Hostile paths are rejected.

The illustrated book's backup is 23.1 MB. A round adds about 98 KB when its
pictures are still in the book, so about 2,500 rounds fit in the 256 MiB
archive bound. A round whose pictures were later deleted from the book
carries them, up to its 11.5 MB. When a backup would exceed the size, the
expanded size or the entry count, it fails with `ArchiveTooLargeError`
before anything is written, and the existing backup is left unchanged.

Today's app rejects a backup that contains rounds. Archiving rounds
therefore needs a new backup format version, with the round section
optional and validated on its own.

## What is not yet verified

- **R2.** Whether R2 would require a card was not checked. R2 is not used.
- **Retrying after the reset on the deployment.** The first drill saved no
  round credentials. The retry after 00:00 UTC (`PILOT_RETRY=1`) therefore
  has nothing to resend for it. The retry path is proven locally under
  injected faults. A later drill saves its round to
  `experiments/beta-pilot/.pilot-state.json` so the retry can run remotely.
- **D1 writes and requests past their allowances.** The platform never
  refused them, so neither was observed. The self-enforced budgets in the
  decision make them moot.
- **A 500-reader day.** It was projected from measured unit costs, not run.

## Consequences

- Ticket 27 must count usage from the `meta` D1 returns and KV calls, keep
  daily budgets below every allowance and fail closed when they run out.
  The prototype's `x-pilot-usage` header shows what to count.
- Publishing a 150,000-word version used up to 9 ms of CPU, against a 10 ms
  limit the platform does not enforce today but may. The real service
  should check part presence with fewer, larger queries, or split
  publication across calls.
- Picture reads are slow at the tail, 6.9 s at worst. Readers should keep
  pictures locally and show text first.
- Feedback costs 3 rows written per submission. That makes it the limiting
  resource on busy days, and the first thing to shrink if needed.
- Removing a round costs as many rows written as it stored. Removals should
  be spread across days or counted against the budget.
- Observability stays off. Turning it on needs a decision about caller IP
  and location data.
- The backup format changes before ticket 23 relies on archival.
- The prototype stays in `experiments/` as a reproducible check. It is not
  the start of the service. The pilot deployment now runs with the burn
  routes off. A new drill redeploys with `BURN` enabled.
