# 03 — Activate sharing and recover a book

**What to build:** Let an invited author enable sharing in one browser and recover control of a specific book from another device. Ordinary authoring and reading continue without activation.

**Blocked by:** 01 — Test the $0 pilot

**Status:** ready-for-agent

**Completed:** 2026-12-27

- [x] Start hosted work only if ticket 01 establishes a viable $0 plan. Provide a command-line way to issue a one-time activation code. Redeem it once, even with competing requests. Explain invalid, spent and unavailable cases without revealing credentials.
- [x] Allow one activated installation to enable sharing for multiple books. Generate a separate downloadable recovery key only as each book is enabled. Explain safe storage and the difference between installation activation and book recovery.
- [x] On a fresh browser, use the key to regain control of only its matching book and existing rounds. Require separate activation to enable new books. Importing a book or knowing its title, local entry or portable identity grants no online rights.
- [x] Enforce permissions on the service over encrypted connections with private storage. Keep codes, keys, invitation secrets, manuscript and feedback out of logs. Exclude credentials from ordinary full backups and all book transfers. Disclose privileged administrator access before online use.
- [x] Verify issuance, concurrent redemption, independent copies, invalid and wrong-book keys, cross-browser recovery and interrupted requests. With no service or activation, test offline writing, personal reading, PDF export, backup and book transfer without prompts.

## Comments

2026-12-27 (agent): Implemented on `feat/beta-03-sharing-access`, stacked on
ticket 01's branch. See
[ADR 0045](../../../docs/adr/0045-author-access-and-recovery.md).

- **Service:** a Worker in `service/`. Each browser exchanges its activation,
  or a book's recovery key, for its own grant for that book. The recovery key
  is downloaded once and never stored in the browser.
- **Codes:** `npm run sharing:codes` issues them and stores only their
  hashes.
- **Credentials:** they live in a separate `the-novel-way-sharing` database,
  so no backup, transfer or diagnostic holds them.
- **Without a service:** the panel exists only in builds that set
  `VITE_SHARING_SERVICE_URL`.

Verified:

- typecheck, lint, the format check and the production build;
- 670 unit tests;
- 19 service tests under Miniflare (`npm run test:service`), including 20
  concurrent redemptions and lost or unsent answers;
- the full behavior browser profile: 592 passed in Chromium and Firefox,
  including the 4 new sharing journeys in each;
- 74 offline production journeys;
- the browser profile check.

Limitations:

- The service is local only. It was not deployed, by the maintainer's
  choice.
- It has no usage budgets yet (ticket 27).
- No grant can be revoked yet.
