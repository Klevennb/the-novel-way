# 16 — Group the toolbar and keep room below the typed line

**What to build:** The formatting toolbar has no groups and takes three rows on a phone, and the line being typed touches the bottom of the window. (F47, F48)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Group toolbar actions as text, block, insert and history, with visible separation and a sensible wrap on a phone.
- [ ] Keep about three lines of space below the line being typed while typing.
- [ ] Clicking anywhere in the text must not scroll the page. Don't use ProseMirror's bottom `scrollMargin` or `scrollThreshold` for this; see the review doc for why it was dropped.
- [ ] Browser tests cover the toolbar at 360px, typing at the bottom of the window, and the read-only footnote and citation marker clicks that broke last time.
