# Close rounds at a deadline by the service clock, and reopen them

Accepted December 28, 2026 for beta reading ticket 06.

An author can give a round an optional closing date, change or remove it
while the round is open, and reopen a closed round, including one whose
deadline has passed. Readers see exactly when access and withdrawal end.
This extends [publishing and closing](0046-publish-and-close-rounds.md) and
[personal links](0047-personal-links.md).

## The deadline is a stored time, not a job

Migration `0004_round_deadlines.sql` adds `closes_at` and `reopened_at` to
`rounds`. Reaching the deadline changes no row. A round is open only while
its stored state is `open` and `closes_at` is unset or later than the
service clock. Every read applies that rule through one pure function,
`roundAt`, shared by the service and the app. Past its deadline a round
reports `closed`, with `closedAt` equal to its deadline.

So nothing has to run at the deadline, and no author session needs to be
open. A scheduled worker was rejected: it would need a cron trigger, could
run late, and readers could keep access between the deadline and the run.
Writing the closure on the next read was also rejected. It would turn reads
into writes against the free-tier write budget, for no extra safety.

Each request reads the clock once, as `now`, so all its checks agree. A
picture read from KV can be slow, so its access check runs again on a fresh
reading of the clock before the bytes are released. A page loaded before
the deadline therefore cannot authorize a later request. Reading,
pictures and invitations all use the same check. Ticket 09's submissions and
withdrawals must use it too.

Timestamps are normalized to the `toISOString` form at the boundary, so the
service can compare them as text in SQL.

## Changing a round competes safely

`PUT …/rounds/:round/deadline` takes `{ closesAt, current }`.
`POST …/rounds/:round/reopening` takes `{ closesAt, closedAt }`. `current`
and `closedAt` are what the author's page showed. The service reads the
stored round, applies the deadline, and checks what it finds:

- An open round already at the requested deadline answers with success. A
  retry after a lost answer finds its change made.
- A round that the author saw differently is refused with `round-changed`:
  another window extended, closed or reopened it meanwhile.
- A deadline at or before the service clock is refused with
  `deadline-passed`. A deadline must be in the future when it is set.
- Otherwise one conditional `UPDATE` changes the round, matching every
  stored value just read. If anything changed between the read and the
  update, nothing is written and the answer is `round-changed`.

A refused change leaves the round exactly as it was. The dashboard then
shows the round's current state. Closing stays unconditional: it is the
safe direction and needs an explicit confirmation. Closing a round whose
deadline has already passed changes nothing, so it keeps closing at its
deadline.

Reopening clears `closed_at`, sets the new deadline, which may be none, and
records `reopened_at`. Invitations, the published version and, later,
feedback are kept, so readers return with their existing links. Any
restriction a later ticket places on a reader stays in force. The dashboard
shows when a round was reopened.

A deadline can also be given when the round is created. It is checked
against the service clock then. Publishing waits for every part, and the
deadline can pass meanwhile. If it does, the round opens already closed and
the author can reopen it. The app checks the deadline before uploading and
refuses one that has passed, so this is rare.

## What each person is told

The setup form, the confirmation and the dashboard show a deadline in the
viewer's time zone, with the zone's abbreviation and IANA name. The setup
field explains that times are in the author's time zone and that readers
see their own. A reader's **Privacy & sharing** shows the deadline in the
reader's zone. Both sides are told that the author can close the round at
any time, with or without a date, and that closing ends reading and
withdrawal.

At the deadline the reader's page checks access again, so an idle open page
clears itself. If the device's clock runs ahead of the service's, the page
asks again a minute later. The service's answer is what counts.

## Testing with a controlled clock

`service/worker/service.ts` builds the service from a clock.
`worker/index.ts`, the deployed entry, passes the real clock. Service tests
and the browser journeys run `service/tests/clock-worker.ts` instead. It
wraps the same service with a route, `PUT /__test/clock`, that stops the
clock at a given time. The deployed worker has no such route. The tests
check reads just before, at and after a deadline, competing changes, and
authors and readers in different time zones.
