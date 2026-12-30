# Request access before creating a reader

Accepted December 29, 2026 for beta reading ticket 08.

A [general link](0050-general-links.md) can now require manual approval.
Existing links keep immediate entry. Authors can change the method for new
arrivals. Personal links are independent.

## A request grants no reading rights

The applicant reviews their name and optional introduction before sending
them to the author. The browser reserves the same per-service, per-round
credential it uses for immediate entry. It sends the confirmed fields and
that credential to `POST /v1/access-request` under the general link. The
service checks the current method, link, available places and open round in
the write. A stale form cannot join directly or quietly send an application
when the method changes.

The service stores the credential hash with the request. A retry with the
same details can recover the result. A different browser with the same
name has a different credential. `GET /v1/access-request` accepts only the
applicant's own credential and returns only the round ID and decision.
After a lost response or a link replacement the original browser can still
check its request. Closing the round prevents this until reopening.

A pending or declined request has no row in `readers`. The existing checks
on the manifest and all chapter and picture reads therefore protect the
copy without a second access policy. Later private interactions must use
the same reader check.

## Grant a place once

The dashboard shows a count. It loads pending names, introductions, request
times and IDs on demand through `GET …/rounds/:round/requests`. This and
the decision route, `PUT …/rounds/:round/requests`, require the grant for
the book that owns the round.

An approval is a single conditional insert into `readers` using the saved
credential hash. The insert checks the request is still pending, the
version is published, the round is open by the service clock and there is
a place under the current limit. A decline instead records a time only if
there is no reader. D1 serializes these writes. The status view derives
approval from the reader row so there is no separate approval flag to
update. Retrying the same decision succeeds, and a competing opposite
decision cannot reverse it.

Pausing or replacing a link stops new requests through it. The author can
still decide existing requests. Switching to immediate entry never admits
a pending or declined credential. Someone using a new browser profile is
a new person as far as this account-free service can tell.
