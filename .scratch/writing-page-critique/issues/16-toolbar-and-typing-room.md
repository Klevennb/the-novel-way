# 16 — Group the toolbar and keep room below the typed line

**What to build:** The formatting toolbar has no groups and takes three rows on a phone, and the line being typed touches the bottom of the window. (F47, F48)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Completed:** 2027-01-01

- [x] Group toolbar actions as text, block, insert and history, with visible separation and a sensible wrap on a phone.
- [x] Keep about three lines of space below the line being typed while typing.
- [x] Clicking anywhere in the text must not scroll the page. Don't use ProseMirror's bottom `scrollMargin` or `scrollThreshold` for this; see the review doc for why it was dropped.
- [x] Browser tests cover the toolbar at 360px, typing at the bottom of the window, and the read-only footnote and citation marker clicks that broke last time.

## Comments

2027-01-01 (agent): Implemented on `feat/toolbar-groups-typing-room`. The
toolbar holds four named groups (Text style, History, Block type, Insert)
that wrap whole; on a 360px phone it is 252px tall instead of 300px. After a
typed change, `manuscript/typing-room.ts` scrolls so three lines stay below
the caret. Clicks only move the selection, so they never scroll, and
ProseMirror's bottom margins are untouched. Focus mode pads the text by three
lines so the room exists at any text size.
`tests/browser/toolbar-and-typing-room.spec.ts` fails against the dropped
`scrollMargin` approach. See ADR 0062.
