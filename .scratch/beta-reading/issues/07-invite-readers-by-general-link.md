# 07 — Invite readers by general link

**What to build:** Let an author admit readers immediately through a general link while keeping each reader’s identity separate and giving the author control over new admissions.

**Blocked by:** 05 — Read through a personal link

**Status:** ready-for-agent

- [ ] Use both personal and general invitations in the same round. Assign a pseudonym on general admission, allow an optional display name and remember that reader in the same browser without sign-in.
- [ ] Explain that a different browser or cleared browser data creates a new identity. A matching display name never grants access to someone else’s history, drafts or conversations.
- [ ] Enforce the configured general-link reader limit on the service, including simultaneous arrivals at the last place. Returning readers do not consume another place. Explain full and paused states before admitting a new reader.
- [ ] Let the author pause new invitations or replace a compromised general link. Invalidate the previous link for new admissions without silently removing admitted readers or disturbing personal links.
- [ ] Test immediate entry, return, duplicate names, cleared storage, capacity races, pause and replacement across separate browsers and rounds. Check that no author credentials or other readers’ private data reach the invitation page.
