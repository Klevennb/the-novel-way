# 06 — Schedule and reopen rounds

**What to build:** Let authors schedule a round’s closure, extend the deadline or reopen a closed round. Readers can tell exactly when access and withdrawal end.

**Blocked by:** 04 — Publish and close a private round

**Status:** ready-for-agent

**Completed:** 2026-12-28

- [x] Offer an optional closing date during setup and on the dashboard. Explain the effective deadline and time zone to both parties. Disclose that manual closure also ends access, even if no deadline is set.
- [x] Use the service clock to enforce closure at the deadline even when no author session is open. Apply the same checks as manual closure to reader content, pictures, submissions and withdrawal. A previously loaded page cannot authorize a late request.
- [x] Allow the author to extend the deadline and reopen a closed round, including an expired one. Make the resulting state and deadline clear, keep the online history and respect existing access restrictions.
- [x] Test just before, at and after the deadline with a controlled clock, a different client time zone, stale open tabs and competing close, extend and reopen actions. Verify an unsuccessful change preserves the prior state.

## Comments

2026-12-28 (agent): Implemented on `feat/beta-06-schedule-rounds`. See
[ADR 0048](../../../docs/adr/0048-round-deadlines.md).

- **Closing date:** an optional **Closing date** at setup, shown in the
  confirmation, and **Change closing date…** on the dashboard. Deadlines
  show in the viewer's time zone with its name. Authors and readers are
  told that closing by hand ends access at any time, with or without a date.
- **Service clock:** migration `0004_round_deadlines.sql`. Reaching a
  deadline writes nothing. Every read treats an open round past its
  deadline as closed at it, so no job or author session is needed. Reading,
  pictures and invitations share one check; ticket 09's submissions and
  withdrawals must use it too. The reader page also asks again at the
  deadline.
- **Reopening:** **Reopen round…** works on any closed round, including an
  expired one, with an optional new date. Invitations and the copy are
  kept, and the dashboard shows when the round was reopened.
- **Competing changes:** deadline changes and reopening compare against
  what the author saw. A stale tab gets "changed in another window" and
  the round keeps its prior state. A retry after a lost answer succeeds.
- **Controlled clock:** the service is built from a clock. Tests run
  `service/tests/clock-worker.ts`, which can stop it; the deployed entry
  has no such route.

Verified:

- typecheck, lint, the format check, the browser profile check and the
  production build;
- 689 unit tests (7 new);
- 44 service tests (4 new): just before, at and after a deadline,
  extending, reopening an expired round, refused changes and competing
  close, extend and reopen requests;
- the full behavior browser profile: all 614 passed in Chromium and
  Firefox. A first run had 3 failures, all fixed here:
  - The ticket 04 journey still expected the old closed-round wording. It
    now expects the new wording, which adds "and can reopen it".
  - `sharing-access` "credentials stay out of backups…" failed in Firefox
    about 1 run in 35. The download buttons it clicks move as the panels
    above them finish loading. A mouse press and release can then land on
    different spots, so the button gets focus but no click. The test now
    presses Enter on the focused button instead, and passed 30 repeated
    Firefox runs;
- 74 offline production journeys.

Limitations:

- Submissions and withdrawal don't exist yet. They must call the same
  open-round check when ticket 09 adds them.
- If a deadline passes while a round is still uploading, the round opens
  already closed and the author must reopen it. The app checks the date
  before uploading, so this needs a very slow upload.
- The service was not deployed, and the coverage profile was not run.
