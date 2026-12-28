# 05 — Read through a personal link

**What to build:** Let a named reader open a personal invitation without signing in, read the shared version in a dedicated interface and return using the same link on another device.

**Blocked by:** 04 — Publish and close a private round

**Status:** ready-for-agent

**Completed:** 2026-12-28

- [x] Let the author assign a name and create a personal link for one round. Warn both parties that anyone with the link can read private conversations, submit feedback and withdraw it as that reader. Never expose the link in logs, unrelated views or book files.
- [x] Restore the same reader identity on another device without access to the bookshelf, authoring tools, other rounds or unselected content. Check access to the version and pictures on the service. Explain invalid links and closed rounds without returning protected data.
- [x] Offer scrolling, keyboard chapter navigation, reader-facing pictures and markers, reading preferences and local position restoration. Scope local state by reader, round and version. Do not request a PDF or report reading activity by default.
- [x] Keep Privacy & sharing available. Explain progress privacy, any closing date, loss of withdrawal rights on closure and the limits of retracting saved copies. Keep the loaded chapter readable during a connection loss, make the outage visible and recheck access on reconnect before retrieving more.
- [x] Exercise the link in two browser contexts and verify identity, local position isolation, accessible narrow-screen reading, offline interruption, reconnection after closure and denial of unrelated content.

## Comments

2026-12-28 (agent): Implemented on `feat/beta-05-personal-link`. See
[ADR 0047](../../../docs/adr/0047-personal-links.md).

- **Invitations:** **Invite reader…** on an open round asks for a name and
  creates a personal link. The browser generates the reader ID and secret,
  so a retry after a lost answer reuses them. The link is shown only in the
  dialog. The service stores only a hash of the secret, and the dashboard
  shows an invitation count.
- **Reader page:** `/beta-reader.html` takes the secret from the URL
  fragment and removes it from the address bar. It reuses the scrolling
  reader's chapters, markers, settings and saved place, stored in
  `localStorage` per reader, round and version. It has no bookshelf,
  writing tools, PDF controls or activity reporting.
- **Service:** migration `0003_readers.sql`. `GET /v1/reading` and
  `GET /v1/reading/parts/:sha256` resolve the reader's open, published
  version on every request. A picture is checked again after it is read
  from KV.
- **Connection loss:** the loaded chapter stays readable and navigation
  pauses. When the connection returns, the page checks access before it
  fetches anything more, and a closed round clears the page.

Verified:

- typecheck, lint, the format check, the browser profile check and the
  production build;
- 682 unit tests;
- 40 service tests;
- the full behavior browser profile: 608 passed in Chromium and Firefox,
  including the 4 new personal link journeys in each;
- 74 offline production journeys.

Limitations:

- The closing date is always null until ticket 06 adds scheduled closing.
- Only the current chapter is kept in memory, so revisiting a chapter
  fetches it again. The pilot must budget for these reads (see ADR 0047).
- After a reload, the reader needs the original link again.
- The service was not deployed, and the coverage profile was not run.
