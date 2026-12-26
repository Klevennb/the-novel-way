# 08 — Approve access requests

**What to build:** Let an author require approval for a general invitation. An applicant can return in the same browser to learn the decision and start reading only after approval.

**Blocked by:** 07 — Invite readers by general link

**Status:** ready-for-agent

- [ ] Offer immediate entry and manual approval as distinct choices. For approval, collect a self-reported name and optional introduction. Show the recipient, exact details and purpose before the applicant confirms.
- [ ] Show pending requests for the right round on the dashboard. Allow only its author to approve or decline. Present a useful empty state and a recoverable error if a decision could not be saved.
- [ ] Remember the applicant in that browser. Show pending, declined or approved status on return. Keep chapter text, pictures, discussions and other applicants’ details unavailable while access is pending or denied.
- [ ] Check the round state and reader limit when granting access. Repeated submissions or simultaneous decisions must not create duplicate identities or overfill a round.
- [ ] Test the request-to-reading journey from two browsers, same-name applicants, pending access checks, a declined request, closure before approval and two approvals racing for the final place.
