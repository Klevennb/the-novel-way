# 06 — Schedule and reopen rounds

**What to build:** Let authors schedule a round’s closure, extend the deadline or reopen a closed round. Readers can tell exactly when access and withdrawal end.

**Blocked by:** 04 — Publish and close a private round

**Status:** ready-for-agent

- [ ] Offer an optional closing date during setup and on the dashboard. Explain the effective deadline and time zone to both parties. Disclose that manual closure also ends access, even if no deadline is set.
- [ ] Use the service clock to enforce closure at the deadline even when no author session is open. Apply the same checks as manual closure to reader content, pictures, submissions and withdrawal. A previously loaded page cannot authorize a late request.
- [ ] Allow the author to extend the deadline and reopen a closed round, including an expired one. Make the resulting state and deadline clear, keep the online history and respect existing access restrictions.
- [ ] Test just before, at and after the deadline with a controlled clock, a different client time zone, stale open tabs and competing close, extend and reopen actions. Verify an unsuccessful change preserves the prior state.
