# 05 — Read through a personal link

**What to build:** Let a named reader open a personal invitation without signing in, read the shared version in a dedicated interface and return using the same link on another device.

**Blocked by:** 04 — Publish and close a private round

**Status:** ready-for-agent

- [ ] Let the author assign a name and create a personal link for one round. Warn both parties that anyone with the link can read private conversations, submit feedback and withdraw it as that reader. Never expose the link in logs, unrelated views or book files.
- [ ] Restore the same reader identity on another device without access to the bookshelf, authoring tools, other rounds or unselected content. Check access to the version and pictures on the service. Explain invalid links and closed rounds without returning protected data.
- [ ] Offer scrolling, keyboard chapter navigation, reader-facing pictures and markers, reading preferences and local position restoration. Scope local state by reader, round and version. Do not request a PDF or report reading activity by default.
- [ ] Keep Privacy & sharing available. Explain progress privacy, any closing date, loss of withdrawal rights on closure and the limits of retracting saved copies. Keep the loaded chapter readable during a connection loss, make the outage visible and recheck access on reconnect before retrieving more.
- [ ] Exercise the link in two browser contexts and verify identity, local position isolation, accessible narrow-screen reading, offline interruption, reconnection after closure and denial of unrelated content.
