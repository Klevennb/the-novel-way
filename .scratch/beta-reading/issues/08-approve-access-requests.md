# 08 — Approve access requests

**What to build:** Let an author require approval for a general invitation. An applicant can return in the same browser to learn the decision and start reading only after approval.

**Blocked by:** 07 — Invite readers by general link

**Status:** ready-for-agent

**Completed:** 2026-12-29

- [x] Offer immediate entry and manual approval as distinct choices. For approval, collect a self-reported name and optional introduction. Show the recipient, exact details and purpose before the applicant confirms.
- [x] Show pending requests for the right round on the dashboard. Allow only its author to approve or decline. Present a useful empty state and a recoverable error if a decision could not be saved.
- [x] Remember the applicant in that browser. Show pending, declined or approved status on return. Keep chapter text, pictures, discussions and other applicants’ details unavailable while access is pending or denied.
- [x] Check the round state and reader limit when granting access. Repeated submissions or simultaneous decisions must not create duplicate identities or overfill a round.
- [x] Test the request-to-reading journey from two browsers, same-name applicants, pending access checks, a declined request, closure before approval and two approvals racing for the final place.

## Comments

Implemented on `feat/beta-08-approve-access-requests` in [PR #47](https://github.com/Klevennb/the-novel-way/pull/47).
See
[ADR 0051](../../../docs/adr/0051-access-requests.md).

- Immediate entry remains the default. Manual approval asks for a name and
  optional introduction, then shows the applicant what the author will see
  before they choose **Send request**.
- The same browser can check its own request after an interruption. Only
  approval creates a reader. The service checks the round, closing date
  and current limit in that write. Duplicate submissions and retries use
  the original browser credential.
- The author can review pending requests by round, retry decisions after
  lost responses and inspect a closed round without reopening it. Changing
  the entry method leaves pending requests for an explicit decision.

Formatting, lint, type checking, browser profile discovery and the
production build passed. All 695 unit tests, 53 service tests, 18 targeted
Chromium and Firefox checks and both offline beta reading checks passed
across runs. After timeouts and service setup failures, the unit suite,
profile discovery, both affected service files and the general-link and
approval browser tests passed on rerun with unchanged timeouts.

The full browser and coverage profiles were not run. Migration
`0006_access_requests.sql` was tested locally. No deployment was made.
