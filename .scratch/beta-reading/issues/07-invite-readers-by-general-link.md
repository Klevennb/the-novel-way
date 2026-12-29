# 07 — Invite readers by general link

**What to build:** Let an author admit readers immediately through a general link while keeping each reader’s identity separate and giving the author control over new admissions.

**Blocked by:** 05 — Read through a personal link

**Status:** ready-for-agent

**Completed:** 2026-12-29

- [x] Use both personal and general invitations in the same round. Assign a pseudonym on general admission, allow an optional display name and remember that reader in the same browser without sign-in.
- [x] Explain that a different browser or cleared browser data creates a new identity. A matching display name never grants access to someone else’s history, drafts or conversations.
- [x] Enforce the configured general-link reader limit on the service, including simultaneous arrivals at the last place. Returning readers do not consume another place. Explain full and paused states before admitting a new reader.
- [x] Let the author pause new invitations or replace a compromised general link. Invalidate the previous link for new admissions without silently removing admitted readers or disturbing personal links.
- [x] Test immediate entry, return, duplicate names, cleared storage, capacity races, pause and replacement across separate browsers and rounds. Check that no author credentials or other readers’ private data reach the invitation page.

## Comments

Implemented on `feat/beta-07-general-links` in [PR #46](https://github.com/Klevennb/the-novel-way/pull/46).
See [ADR 0050](../../../docs/adr/0050-general-links.md).

- Authors can create, pause, resume and replace a general link. The
  default limit is 20 readers. Personal invitations use no general places.
- A conditional D1 insert checks the current link, capacity and deadline
  together. Replacing the link preserves existing reader credentials.
- A browser reserves one credential per service and round before joining.
  A retry can recover an admission after a lost response. A display name
  never establishes identity.

Formatting, lint, type checking, browser profile discovery and the
production build passed, along with 692 unit tests and 48 service tests.
Chromium and Firefox passed 28 distinct sharing checks covering general
links, personal links, scheduling and publishing, plus both offline beta
reading checks. These included recovery after a lost response and returning
to two rounds with different names and reading places.

Ticket 08 covers approval before admission. The full browser and coverage
profiles were not run. Migration `0005_general_links.sql` was tested
locally. The service was not deployed.
